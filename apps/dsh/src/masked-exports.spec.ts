// Reads back everything a tab exports, both halves of the plugin run over files on disk: no byte of it holds
// a value a mask hides.
import '@arbitrary-ui/shipped/install-core';
import {
	everyExport,
	shownToExport
} from '@arbitrary-ui/viewer/preview-page/export-testing';
import {
	describeMaskedExports,
	type Files
} from '@arbitrary-ui/viewer/preview-page/masked-exports-testing';
import type { ToolbarExports } from '@arbitrary-ui/viewer/preview-page/toolbar';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apply } from './host';
import {
	backend,
	removeTempDirs,
	tempDir,
	versionOf,
	writeUnder
} from './host-testing';
import { listFiles, loadDocument, readNamedFile } from './loader';
import { folderBeside } from './services';
import type { DshContext } from './types';

afterEach(() => {
	removeTempDirs();
	vi.unstubAllGlobals();
});
beforeEach(() => {
	vi.stubGlobal('document', { documentElement: { lang: 'en' } });
});

type Handler = (
	method: string,
	payload: unknown,
	signal: AbortSignal,
	peer: unknown
) => Promise<unknown>;

/** Joins the page's half to the Host's, over a workspace at `root`; a file named in `tooLarge` is refused. */
function harness(root: string, tooLarge: readonly string[] = []) {
	const api = backend(root);
	let handler: Handler;
	apply({
		connection: {
			rpc: {
				handle: (_: string, h: Handler) => {
					handler = h;
					return () => Promise.resolve();
				}
			}
		},
		get: (name: string) =>
			({ fs: api.fs, workspaceFiles: { scopeOf: api.scopeOf } })[name]
	} as never);
	return {
		get: () => ({
			rpc: {
				call: (_: string, method: string, payload: unknown) =>
					handler(method, payload, new AbortController().signal, {
						principal: { kind: 'owner' }
					})
			}
		}),
		remote: {
			workspaceFiles: {
				readBytes: (_: string, path: string) => {
					const file = resolve(root, path);
					if (tooLarge.some((name) => file.endsWith(name)))
						return Promise.resolve({
							ok: false,
							error: { code: 'workspace-file/too-large', message: 'Too large' }
						});
					return Promise.resolve({
						ok: true,
						value: {
							data: new Uint8Array(readFileSync(file)),
							version: versionOf(file),
							eof: true
						}
					});
				}
			}
		}
	} as unknown as DshContext;
}

/** Opens the first of `files` as a tab does and exports it in every way it has. */
async function exported(files: Files, tooLarge?: readonly string[]) {
	const root = tempDir();
	for (const [path, data] of Object.entries(files))
		writeUnder(root, path, data);
	const ctx = harness(root, tooLarge);
	const loaded = await loadDocument(
		ctx,
		'session-1',
		Object.keys(files)[0],
		new AbortController().signal
	);
	const exports: ToolbarExports = {
		runtime: () => Promise.resolve({ js: '', css: '' }),
		folder: () =>
			folderBeside(
				{
					everyFileBeside: (file) => listFiles(ctx, file, { every: true }),
					localFile: (file, path) => readNamedFile(ctx, file, path)
				},
				loaded
			)
	};
	return everyExport(shownToExport(loaded.shown.doc, exports), exports);
}

await describeMaskedExports((files) => exported(files));

describe('a file over the Host’s limit', () => {
	it('is named as left behind, not dropped without a word', async () => {
		const saved = await exported(
			{
				'report.md': '[Orders](orders.csv "embed")\n',
				'orders.csv': 'id\n1\n'
			},
			['orders.csv']
		);
		for (const s of saved) expect(s.notes.join()).toContain('orders.csv');
	});
});
