// Lets options reach a markdown file's data by a name rather than by its place among the blocks:
// ` ```csv #sales ` is `$.blocks.sales`, `[Timings](timings.csv "embed")` is `$.blocks.timings`,
// the first table or data block under `## Over time` is
// `$.blocks["#over-time"]`. A place (`$.blocks[3].value`) moves whenever the text above it
// gains a paragraph; a name doesn't. The viewer still walks the blocks by place, so names are
// turned into places when the options are read, and places back into names when the view is saved.
import {
	bareName,
	EACH,
	nameInMarkdown,
	parsePattern,
	pathPattern,
	writtenKey,
	type AuiOptions,
	type Path
} from '../aui';
import { markdownHeadings, MarkdownDoc } from '../markdown';
import { headingAnchors } from './heading-anchors';
import { setOwn } from '../record';

interface BlockNames {
	/** Finds a block's place by its fence's name or `#` and its heading's anchor. */
	places: Map<string, number>;
	/** Gives the name Save view writes for the block at a place: its own, else its heading's. */
	names: Map<number, string>;
}

const NAMES = new WeakMap<MarkdownDoc, BlockNames>();

/**
 * Names each table, data block and embed: by its fence's name or its file's (`timings.csv` → `timings`), the
 * first block of a name taking it, and the first under a heading by that heading's numbered anchor (headingAnchors).
 */
function blockNames(doc: MarkdownDoc): BlockNames {
	let found = NAMES.get(doc);
	if (found) return found;
	const places = new Map<string, number>();
	const names = new Map<number, string>();
	const headings = markdownHeadings(doc);
	const anchors = headingAnchors(headings.map((x) => x.text));
	let h = -1;
	doc.blocks.forEach((b, i) => {
		while (h + 1 < headings.length && headings[h + 1].block < i) h++;
		// A table of contents holds nothing options could reach.
		if (b.kind === 'text' || b.kind === 'contents') return;
		if (b.kind !== 'table' && b.name && !places.has(b.name)) {
			places.set(b.name, i);
			names.set(i, b.name);
		}
		if (h < 0) return;
		const anchor = `#${anchors[h]}`;
		if (anchor === '#' || places.has(anchor)) return;
		places.set(anchor, i);
		if (!names.has(i)) names.set(i, anchor);
	});
	found = { places, names };
	NAMES.set(doc, found);
	return found;
}

/** Finds the place of the block options reach by `name` (`sales`): the first that has it, in the same letter case. */
export const blockNamed = (doc: MarkdownDoc, name: string) =>
	blockNames(doc).places.get(name);

/** Lists the names options reach the block at place `i` by, the one Save view writes first. */
export function namesOfBlock(doc: MarkdownDoc, i: number): string[] {
	const { places, names } = blockNames(doc);
	const first = names.get(i);
	const all = [...places].flatMap(([name, at]) => (at === i ? [name] : []));
	return first === undefined ? all : [...new Set([first, ...all])];
}

/** Holds the field a block's data sits in: a table's rows, a data block's or an embedded file's value. */
const fieldOf = (doc: MarkdownDoc, i: number) =>
	doc.blocks[i]?.kind === 'table' ? 'rows' : 'value';

/** Lists where a markdown file at `at` is, and those in it: a file embedded in it and read into its place. */
export const markdownPlaces = (doc: MarkdownDoc, at: Path = []): Path[] => [
	at,
	...doc.blocks.flatMap((b, i) =>
		b.kind === 'data' && b.value instanceof MarkdownDoc
			? markdownPlaces(b.value, [...at, 'blocks', i, 'value'])
			: []
	)
];

/** Names the fields a markdown file holds its data in, which a column may be called too. */
const HOLDERS = new Set(['frontMatter', 'blocks', 'text', 'value', 'rows']);

/** Reads a pattern's segment as a path's: `*` as every item, digits as a place. */
function pathSegment(s: string | number): Path[number] {
	if (s === '*') return EACH;
	return typeof s === 'string' && /^\d+$/.test(s) ? Number(s) : s;
}

/** Writes a pattern's segments back as a pattern; a heading's anchor quoted, `["#over-time"]`, as it reads. */
const patternOf = (segments: readonly (string | number)[]): string =>
	pathPattern(segments.map(pathSegment));

/**
 * Returns the options with each key that names a block (`$.blocks.sales`, `$.blocks["#over-time"].city`)
 * turned into the block's place (`$.blocks[3].value`, `$.blocks[5].rows.city`); the options themselves
 * where none does. A bare name such as `value` is written to reach the file's data, never what holds it
 * (nameInMarkdown). A block's name no block has stays as it was, reaching nothing. `under`: where `doc` sits
 * in the document the options name, as a compared file sits under its key (`$.first.blocks.sales`). A key
 * for every side (`$[].blocks.sales`) stays too, for the next.
 */
export function placeBlockOptions(
	auiOptions: AuiOptions,
	doc: MarkdownDoc,
	under: Path = []
): AuiOptions {
	const placed = namedKeys(auiOptions, doc, under);
	if (!placed.size) return auiOptions;
	const out = { ...auiOptions };
	for (const [key, at] of placed) {
		if (
			bareName(key)
			|| under.every((s, i) => parsePattern(key)![i] === String(s))
		)
			delete out[key];
		setOwn(out, at, { ...out[at], ...auiOptions[key] });
	}
	return out;
}

/**
 * Maps each key of the options that names a block to the key at its place: `$.blocks.sales` →
 * `$.blocks[3].value`, and a bare name that could be taken for what holds the data to one that can't. The keys that name no block, or one the file doesn't have, aren't in it.
 */
function namedKeys(
	auiOptions: AuiOptions,
	doc: MarkdownDoc,
	under: Path = []
): Map<string, string> {
	const out = new Map<string, string>();
	const prefix = pathPattern(under);
	for (const key of Object.keys(auiOptions)) {
		const bare = bareName(key);
		if (bare) {
			if (!HOLDERS.has(bare.name)) continue;
			const at = nameInMarkdown(key, markdownPlaces(doc, under));
			if (at !== key) out.set(key, at);
			continue;
		}
		const all = parsePattern(key);
		const segments =
			all && under.every((s, i) => all[i] === String(s) || all[i] === '*')
				? all.slice(under.length)
				: undefined;
		const name = segments?.[0] === 'blocks' ? segments[1] : undefined;
		if (!segments || !name || name === '*' || /^\d+$/.test(name)) continue;
		const i = blockNames(doc).places.get(name);
		if (i === undefined) continue;
		const field = fieldOf(doc, i);
		const rest = segments.slice(2);
		if (rest[0] === field) rest.shift();
		out.set(key, prefix + patternOf(['blocks', i, field, ...rest]).slice(1));
	}
	return out;
}

/**
 * Finds the pattern to write an edit at, for an edit the viewer made at a block's place: the key the
 * options already give it under (a name, or the place itself) when there is one, so an option taken off
 * leaves that key; else the block's name, which editing the text can't move.
 */
export function blockEditPattern(
	pattern: string,
	auiOptions: AuiOptions,
	doc: MarkdownDoc
): string {
	if (bareName(pattern)) return writtenKey(pattern);
	for (const [key, at] of namedKeys(auiOptions, doc))
		if (at === pattern) return key;
	return Object.hasOwn(auiOptions, pattern)
		? pattern
		: nameBlockPattern(pattern, doc);
}

/**
 * Turns a pattern at a block's place (`$.blocks[3].value[].city`) into one by the block's name
 * (`$.blocks.sales[].city`), for writing to the options; the pattern as it was when the block has none.
 */
export function nameBlockPattern(pattern: string, doc: MarkdownDoc): string {
	const segments = parsePattern(pattern);
	if (segments?.[0] !== 'blocks' || !/^\d+$/.test(segments[1] ?? ''))
		return pattern;
	const i = Number(segments[1]);
	const name = blockNames(doc).names.get(i);
	if (!name) return pattern;
	const rest = segments.slice(2);
	if (rest[0] === fieldOf(doc, i)) rest.shift();
	return patternOf(['blocks', name, ...rest]);
}
