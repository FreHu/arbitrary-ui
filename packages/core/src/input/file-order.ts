// Orders files opened together. Two versions of one thing go the earlier first: `inTheirOrder` for
// every host and every kind of comparison.

import { extensionStart } from './file-name';
import { dataStem } from './sidecar';

/** Lists the words in a file's name that make it the earlier of two versions. */
const EARLIER = new Set([
	'before',
	'old',
	'orig',
	'original',
	'prev',
	'previous',
	'baseline',
	'bak',
	'backup'
]);
/** Lists the words in a file's name that make it the later of two versions. */
const LATER = new Set(['after', 'new', 'next', 'updated', 'latest']);

/** Splits a name into its words, in lower case. */
const wordsOf = (name: string) =>
	name
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/**
 * Leaves each name the words not every name has: `old-town-before.md` and `old-town-after.md` keep
 * `before` and `after`.
 */
function wordsApart(files: { name: string }[]): string[][] {
	const words = files.map((f) => wordsOf(f.name));
	const count = (list: string[], word: string) =>
		list.filter((w) => w === word).length;
	const shared = new Map(
		words[0]?.map((word) => [
			word,
			Math.min(...words.map((list) => count(list, word)))
		])
	);
	// A name keeps a word as often as it has it beyond every name's count.
	return words.map((list) =>
		list.filter(
			(word, i) => count(list.slice(0, i), word) >= (shared.get(word) ?? 0)
		)
	);
}

/** Ranks a name's words by the version they name: 0 earlier, 2 later, 1 neither. */
function stageOf(words: string[]): number {
	if (words.some((w) => EARLIER.has(w))) return 0;
	return words.some((w) => LATER.has(w)) ? 2 : 1;
}

/**
 * Compares two names without their extensions, counting digits as numbers, and whole where those are
 * equal: `contract.md` ahead of `contract (1).md`, though a space sorts ahead of a dot.
 */
export function compareNames(a: string, b: string): number {
	const compare = (x: string, y: string) =>
		x.localeCompare(y, undefined, { numeric: true });
	const stem = (name: string) => name.slice(0, extensionStart(name));
	return compare(stem(a), stem(b)) || compare(a, b);
}

/** Compares two files by their names (compareNames). */
export const byName = (a: { name: string }, b: { name: string }) =>
	compareNames(a.name, b.name);

/** Moves files named as an earlier version ahead of those named as a later one, where there are both. */
function byStage(files: { name: string }[]) {
	const stages = wordsApart(files).map(stageOf);
	if (!stages.includes(0) || !stages.includes(2)) return;
	const ranked = files.map((f, i) => ({ f, s: stages[i] }));
	ranked.sort((a, b) => a.s - b.s);
	ranked.forEach(({ f }, i) => (files[i] = f));
}

/** Moves a base file (`appsettings.json` beside `appsettings.Production.json`) ahead of those that extend its name. */
function baseFirst(files: { name: string }[]) {
	const isBase = (f: { name: string }) =>
		files.some(
			(g) => g !== f && dataStem(g.name).startsWith(`${dataStem(f.name)}.`)
		);
	files.sort((a, b) => Number(isBase(b)) - Number(isBase(a)));
}

/**
 * Orders two files whose names are alike but for one word, where that word makes one the earlier:
 * `notes.old.md` and `notes.md`, `previous.json` and `current.json`.
 */
function pairByWord(files: { name: string }[]) {
	if (files.length !== 2) return;
	const apart = wordsApart(files);
	if (apart.some((words) => words.length > 1)) return;
	const [a, b] = apart.map(stageOf);
	if (a > b) files.reverse();
}

/**
 * Puts compared files in their order, in place, each rule over those before it:
 * - by their names; `byNames: false` keeps the order picked;
 * - a file named as an earlier version ahead of one named as a later one;
 * - with `base`, a base file ahead of those that extend its name;
 * - of two files named alike but for one word, the one that word makes the earlier.
 */
export function inTheirOrder(
	files: { name: string }[],
	{ byNames = true, base = false } = {}
) {
	if (byNames) files.sort(byName);
	byStage(files);
	if (base) baseFirst(files);
	pairByWord(files);
}
