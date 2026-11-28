// Loads the extension host's bundle as VS Code does: built, required in Node, activated. A module
// the host build can't compile (a runes module without the Svelte plugin) only fails here,
// at load, which VS Code reports as a failed activation and nothing else.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';

const outDir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-host-'));
afterAll(() => rmSync(outDir, { recursive: true, force: true }));

/** Gives itself back for any property, called or not, and takes any assignment. */
const anything: unknown = new Proxy(function () {}, {
	get: (_, key) => (key === 'then' ? undefined : anything),
	// The host sets fields on what it makes (a status bar item's name, text, tooltip).
	set: () => true,
	apply: () => anything,
	construct: () => anything as object
});

/** Reads the host's code: `extension.ts` and the modules beside it, specs left out. */
const hostCode = readdirSync(import.meta.dirname)
	.filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
	.map((f) => readFileSync(join(import.meta.dirname, f), 'utf8'))
	.join('\n');

/** Stubs enough of `vscode` for activate to run: each `vscode.x` the host names, as `anything`. */
const vscode = Object.fromEntries(
	[...hostCode.matchAll(/\bvscode\.(\w+)/g)].map((m) => [m[1], anything])
);

describe('the extension host bundle', () => {
	it('loads and activates in Node', { timeout: 60_000 }, async () => {
		await build({
			configFile: join(import.meta.dirname, '..', 'vite.host.config.ts'),
			logLevel: 'silent',
			build: { outDir, emptyOutDir: true }
		});

		type Load = (request: string, ...rest: unknown[]) => unknown;
		const loader = Module as unknown as { _load: Load };
		const load = loader._load;
		loader._load = (request, ...rest) =>
			request === 'vscode' ? vscode : load(request, ...rest);
		try {
			const extension = createRequire(import.meta.url)(
				join(outDir, 'extension.cjs')
			) as { activate(context: unknown): void };
			const context = {
				subscriptions: [] as unknown[],
				globalState: { setKeysForSync() {} }
			};
			extension.activate(context);
			expect(context.subscriptions.length).toBeGreaterThan(0);
		} finally {
			loader._load = load;
		}
	});
});
