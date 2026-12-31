// Starts an OpenDocument for the specs of it (open-document*.svelte.spec.ts). Importing it sets up and cleans up
// around each test of the file.
import { afterEach, beforeEach, vi } from 'vitest';
import { examples } from '@arbitrary-ui/examples';
import { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
import { freshFolder, writeFiles } from '#web/workspace/opfs-testing.ts';
import { deleteEntry, listEntries, putEntry } from '#web/workspace/store.ts';
import { Workspace } from '#web/workspace/workspace.svelte.ts';
import type { Answer } from './ask.svelte.ts';
import { OpenDocument } from './open-document.svelte.ts';
import type { ShownInit } from './shown-doc.svelte.ts';

/** Lists the examples a document may open. */
export const allExamples = examples([]);

/** Holds the folder a.json, b.json and c.json are in, made anew for each test. */
export let root: FileSystemDirectoryHandle;
/** Ends the document started last. */
export let stop = () => {};

beforeEach(async () => {
	root = await freshFolder('open-document');
	for (const e of await listEntries()) await deleteEntry(e.id);
	await writeFiles(root, {
		'a.json': '{"name": "a"}',
		'a.aui.json': '{"name": {"label": "Name of a"}}',
		'a.css': '.a {}',
		'b.json': '{"name": "b"}',
		'b.aui.json': '{"name": ',
		'b.css': '.b {}',
		'c.json': '{"name": "c"}'
	});
	await putEntry({
		id: 'f',
		kind: 'folder',
		name: 'open-document',
		handle: root,
		openedAt: 1
	});
	for (const name of ['a.json', 'c.json'])
		await putEntry({
			id: name,
			kind: 'file',
			name,
			handle: await root.getFileHandle(name),
			openedAt: 1
		});
});
afterEach(() => {
	stop();
	localStorage.clear();
});

/** Starts an OpenDocument over the workspace remembered above, on `init`, its host's calls counted. */
export async function start(init?: ShownInit) {
	const ws = new Workspace();
	await ws.init();
	const parsed = new DocumentState();
	const host = {
		opened: vi.fn(),
		read: vi.fn(() =>
			parsed.readText({
				text: od.shown.text,
				name: od.shown.dataName,
				fromBytes: od.shown.fromBytes
			})
		),
		locale: () => undefined,
		askUtf8: () => Promise.resolve(false),
		askToSave: vi.fn<(file: string) => Promise<Answer>>(() =>
			Promise.resolve('other')
		)
	};
	let od!: OpenDocument;
	stop = $effect.root(() => {
		od = new OpenDocument({ ws, examples: allExamples, parsed }, host, init);
	});
	return { od, ws, host, parsed };
}
