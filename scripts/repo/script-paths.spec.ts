// The scripts load modules by paths written as text (Vite's `runnerImport('./packages/…')`). A rename
// updates the type import beside such a path but not the text, and the script fails only when run:
// `npm run examples` stopped on a module the move had taken elsewhere.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');
const scripts = path.join(root, 'scripts');

/** Lists the scripts' TypeScript files, every folder down. */
const files = readdirSync(scripts, { recursive: true, encoding: 'utf8' })
	.filter((f) => f.endsWith('.ts'))
	.map((f) => path.join(scripts, f));

/** Matches a quoted path into a package or app, from the repository's root. */
const NAMED = /['"](\.\/(?:packages|apps)\/[^'"]+\.(?:ts|svelte))['"]/g;

it('every module a script loads by a path written as text is where it says', () => {
	const missing = files.flatMap((file) =>
		[...readFileSync(file, 'utf8').matchAll(NAMED)]
			.map((m) => m[1])
			.filter((p) => !existsSync(path.join(root, p)))
			.map((p) => `${path.relative(root, file)}: ${p}`)
	);
	expect(missing).toEqual([]);
});
