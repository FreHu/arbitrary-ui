/**
 * Blanks `declare module '*.svelte'` in Svelte's own types, after every install (package.json's
 * postinstall). svelte-check on TypeScript 7 does the same to the installed file on its first run, so
 * that a missing component is an error rather than a component of any shape. ESLint reads that file
 * on TypeScript 6. Blanked from the start, there is one state: a check changes nothing under a lint.
 *
 * Fails when the declaration is neither there nor blanked: Svelte moved or reworded it, and what a
 * check then does to the file has to be looked at again (docs/development.md, "Two TypeScripts").
 *
 *   node scripts/blank-svelte-types.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/** Matches the declaration as svelte-check does (ts7.js, blankAmbientDeclarations). */
const DECLARATION = /declare module (['"])\*\.svelte\1 \{[\s\S]*?\n\}/g;
/** Matches its first line once blanked: as many spaces as it had characters. */
const BLANKED = new RegExp(
	`^ {${"declare module '*.svelte' {".length}}\r?$`,
	'm'
);

/**
 * Returns `types` with the declaration blanked, each character but the line ends a space, as
 * svelte-check writes it; undefined where it is neither there nor blanked.
 */
export function blankSvelteModule(types: string): string | undefined {
	const blanked = types.replace(DECLARATION, (d) => d.replace(/[^\r\n]/g, ' '));
	return blanked !== types || BLANKED.test(types) ? blanked : undefined;
}

if (import.meta.main) {
	const file = join(
		dirname(createRequire(import.meta.url).resolve('svelte/package.json')),
		'types',
		'index.d.ts'
	);
	const types = readFileSync(file, 'utf8');
	const blanked = blankSvelteModule(types);
	if (blanked === undefined) {
		console.error(
			`${file} has no "declare module '*.svelte'", blanked or not: Svelte changed it. See docs/development.md, "Two TypeScripts".`
		);
		process.exitCode = 1;
	} else if (blanked !== types) writeFileSync(file, blanked);
}
