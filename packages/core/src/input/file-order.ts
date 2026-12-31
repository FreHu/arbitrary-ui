// Orders files opened together. Two versions of one thing go the earlier first: `inTheirOrder` for
// every host and every kind of comparison.

import { dataStem } from './sidecar';

/** Lists the words in a file's name that make it the earlier of two versions. */
const EARLIER = new Set([
	'before',
	'old',
	'orig',
	'original',
	'prev',
	'previous',
	'baseline'
]);
/** Lists the words in a file's name that make it the later of two versions. */
const LATER = new Set(['after', 'new', 'next', 'updated', 'latest']);

/** Splits a name into its words, in lower case. */
const wordsOf = (name: string) =>
	name
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/** Ranks a word by the version it names: 0 earlier, 2 later, undefined for neither. */
function stageOfWord(word: string): 0 | 2 | undefined {
	if (EARLIER.has(word)) return 0;
	return LATER.has(word) ? 2 : undefined;
}

/** Ranks a file's name by the version a word in it names: 0 earlier, 2 later, 1 neither. */
function stageOf(name: string): number {
	const stages = wordsOf(dataStem(name)).map(stageOfWord);
	if (stages.includes(0)) return 0;
	return stages.includes(2) ? 2 : 1;
}

/**
 * Ranks `name` against `plain` where the two are alike but for one version word `name` has more:
 * `notes.old.md` beside `notes.md` is 0. Returns undefined for names that differ otherwise.
 */
function stageBeside(name: string, plain: string): 0 | 2 | undefined {
	const words = wordsOf(name);
	const rest = wordsOf(plain).join(' ');
	return words
		.map((word, i) =>
			words.toSpliced(i, 1).join(' ') === rest ? stageOfWord(word) : undefined
		)
		.find((stage) => stage !== undefined);
}

/** Compares two files by their names, counting digits as numbers: `2 …` ahead of `10 …`. */
export const byName = (a: { name: string }, b: { name: string }) =>
	a.name.localeCompare(b.name, undefined, { numeric: true });

/** Moves files named as an earlier version ahead of those named as a later one, where there are both. */
function byStage(files: { name: string }[]) {
	const stages = files.map((f) => stageOf(f.name));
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

/** Orders two files named alike but for one version word by that word. */
function pairByWord(files: { name: string }[]) {
	if (files.length !== 2) return;
	const [a, b] = files.map((f) => f.name);
	if (stageBeside(a, b) === 2 || stageBeside(b, a) === 0) files.reverse();
}

/**
 * Puts compared files in their order, in place, each rule over those before it:
 * - by their names; `byNames: false` keeps the order picked;
 * - a file named as an earlier version ahead of one named as a later one;
 * - with `base`, a base file ahead of those that extend its name;
 * - of two files named alike but for one version word, the one that word makes the earlier.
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
