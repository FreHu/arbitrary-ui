// Says how a schema made from several files is applied to them: the `files` entry to put in their folder's
// `aui.json`. Writes nothing itself.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { matchesName } from '@arbitrary-ui/core/input/file-pattern';
import { schemaInAui } from '@arbitrary-ui/core/input/schema-in-aui';
import {
	FOLDER_AUI,
	isDataFile,
	isSchemaName
} from '@arbitrary-ui/core/input/sidecar';

/** Finds how much all of `names` share at their start. */
function sharedStart(names: readonly string[]): string {
	const [first] = names;
	let n = 0;
	while (n < first.length && names.every((name) => name[n] === first[n])) n++;
	return first.slice(0, n);
}

const reversed = (s: string) => [...s].reverse().join('');

/**
 * Finds a pattern that matches `names` and none of `others`: what they share at the start and the end, without a
 * number cut in two (`orders-2026-0`, of May and June, would miss October). Undefined where they share too little.
 */
export function patternOf(
	names: readonly string[],
	others: readonly string[]
): string | undefined {
	const start = sharedStart(names).replace(/\d+$/, '');
	const rest = names.map((n) => reversed(n.slice(start.length)));
	const end = reversed(sharedStart(rest)).replace(/^\d+/, '');
	const pattern = `${start}*${end}`;
	return /\p{L}/u.test(start)
		&& /\.[^.]+$/.test(end)
		&& !others.some((n) => matchesName([pattern], n))
		? pattern
		: undefined;
}

/**
 * Says how to have the schema written at `schema` check the files at `paths`, and others like them. Undefined
 * where their folder's `aui.json` names it for them already.
 */
export function applySchemaHint(
	schema: string,
	paths: readonly string[]
): string | undefined {
	const dirs = [...new Set(paths.map((p) => dirname(resolve(p))))];
	if (dirs.length > 1)
		return `The files are in several folders, and an ${FOLDER_AUI} applies to its own folder alone. To check them against the schema, put a copy of it in each folder and name it in an ${FOLDER_AUI} there.`;
	const [dir] = dirs;
	const names = paths.map((p) => basename(p));
	const others = readdirSync(dir).filter(
		(n) => isDataFile(n) && !isSchemaName(n) && !names.includes(n)
	);
	const from = relative(dir, resolve(schema)).replaceAll('\\', '/');
	// On another drive the path stays absolute; an aui file reaches no folder above its own.
	const reached = !/^(\.\.(\/|$)|\/|[a-z]:)/i.test(from);
	const entry = {
		$: {
			match: patternOf(names, others) ?? names,
			schema: reached ? from : basename(schema)
		}
	};
	const file = join(dir, FOLDER_AUI);
	const there = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
	if (names.every((n) => schemaInAui(there, n)?.written === from))
		return undefined;
	const where =
		there !== undefined
			? `this entry to the "files" list inside "$" in ${file}:\n${stringify(entry)}`
			: `this to ${file}:\n${stringify({ $: { files: [entry] } })}`;
	return `To check these files against the schema, ${reached ? '' : 'move it into their folder and '}add ${where}`;
}
