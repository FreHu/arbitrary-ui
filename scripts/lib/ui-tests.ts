// Finds the VS Code UI tests and what each file of them covers, as its first line says ("// Covers: …").
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './run.ts';

const DIR = join(repoRoot, 'apps', 'vscode', 'ui-tests');

/** Describes one file of UI tests. */
export interface UiTests {
	/** Names the file without its ending: `editing`. */
	name: string;
	/** Says what to run it for a change to; unset where the file doesn't say. */
	covers?: string;
}

/** Lists the files of UI tests, by name. */
export const uiTests = (dir = DIR): UiTests[] =>
	readdirSync(dir)
		.filter((f) => f.endsWith('.uitest.ts'))
		.sort()
		.map((f) => ({
			name: f.replace('.uitest.ts', ''),
			covers: /^\/\/ Covers: (.+)/.exec(readFileSync(join(dir, f), 'utf8'))?.[1]
		}));

/**
 * Picks the files `args` name (`editing`, `editing.uitest.ts` or its path), all with `--all`; the rest of the
 * arguments go on to the test runner. `unknown` lists names no file has.
 */
export function pickedUiTests(
	args: readonly string[],
	files: readonly string[]
) {
	const named = args
		.filter((a) => !a.startsWith('-'))
		.map((a) => a.replace(/^.*[\\/]/, '').replace(/\.uitest\.ts$/, ''));
	return {
		picked: args.includes('--all')
			? [...files]
			: files.filter((f) => named.includes(f)),
		unknown: named.filter((n) => !files.includes(n)),
		flags: args.filter((a) => a.startsWith('-') && a !== '--all')
	};
}
