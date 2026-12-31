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

/** Ranks a file's name by the version a word in it names: 0 earlier, 2 later, 1 neither. */
function stageOf(name: string): number {
	const words = dataStem(name)
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u);
	if (words.some((w) => EARLIER.has(w))) return 0;
	if (words.some((w) => LATER.has(w))) return 2;
	return 1;
}

/** Compares two files by their names, counting digits as numbers: `2 …` ahead of `10 …`. */
export const byName = (a: { name: string }, b: { name: string }) =>
	a.name.localeCompare(b.name, undefined, { numeric: true });

/**
 * Puts compared files in their order, in place: by their names, then, where one is named as an earlier
 * version and another as a later one, those ahead of these. `byNames: false` keeps the order picked
 * among the rest.
 */
export function inTheirOrder(
	files: { name: string }[],
	{ byNames = true } = {}
) {
	if (byNames) files.sort(byName);
	const stages = files.map((f) => stageOf(f.name));
	if (!stages.includes(0) || !stages.includes(2)) return;
	const ranked = files.map((f, i) => ({ f, s: stages[i] }));
	ranked.sort((a, b) => a.s - b.s);
	ranked.forEach(({ f }, i) => (files[i] = f));
}
