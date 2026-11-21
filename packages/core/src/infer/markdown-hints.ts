// Lets hints reach a markdown file's data by a name rather than by its place among the blocks:
// ` ```csv #sales ` is `$.blocks.sales`, the first table or data block under `## Over time` is
// `$.blocks["#over-time"]`. A place (`$.blocks[3].value`) moves whenever the text above it
// gains a paragraph; a name doesn't. The viewer still walks the blocks by place, so names are
// turned into places when the hints are read, and places back into names when the view is saved.
import {
	EACH,
	parsePattern,
	pathPattern,
	type Hints,
	type Path
} from './hints';
import { markdownHeadings, type MarkdownDoc } from './markdown';

/**
 * Writes a heading's anchor as GitHub links to it: lower case, spaces as hyphens, punctuation
 * dropped, letters of any script kept. `## Over time` → `over-time`.
 */
export function headingAnchor(text: string): string {
	return text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
		.replace(/ /g, '-');
}

interface BlockNames {
	/** Finds a block's place by its fence's name or `#` and its heading's anchor. */
	places: Map<string, number>;
	/** Gives the name Save to hints writes for the block at a place: its own, else its heading's. */
	names: Map<number, string>;
}

const NAMES = new WeakMap<MarkdownDoc, BlockNames>();

/** Names each table and data block: by its fence's name, and the first under a heading by that heading's anchor. */
function blockNames(doc: MarkdownDoc): BlockNames {
	let found = NAMES.get(doc);
	if (found) return found;
	const places = new Map<string, number>();
	const names = new Map<number, string>();
	const headings = markdownHeadings(doc);
	let h = -1;
	doc.blocks.forEach((b, i) => {
		while (h + 1 < headings.length && headings[h + 1].block < i) h++;
		if (b.kind === 'text') return;
		if (b.kind === 'data' && b.name && !places.has(b.name)) {
			places.set(b.name, i);
			names.set(i, b.name);
		}
		if (h < 0) return;
		const anchor = `#${headingAnchor(headings[h].text)}`;
		if (anchor === '#' || places.has(anchor)) return;
		places.set(anchor, i);
		if (!names.has(i)) names.set(i, anchor);
	});
	found = { places, names };
	NAMES.set(doc, found);
	return found;
}

/** Holds the field a block's data sits in: a table's rows, a data block's value. */
const fieldOf = (doc: MarkdownDoc, i: number) =>
	doc.blocks[i]?.kind === 'table' ? 'rows' : 'value';

/** Reads a pattern's segment as a path's: `*` as every item, digits as a place. */
function pathSegment(s: string | number): Path[number] {
	if (s === '*') return EACH;
	return typeof s === 'string' && /^\d+$/.test(s) ? Number(s) : s;
}

/** Writes a pattern's segments back as a pattern; a heading's anchor quoted, `["#over-time"]`, as it reads. */
const patternOf = (segments: readonly (string | number)[]): string =>
	`$${segments
		.map((s) =>
			typeof s === 'string' && s.startsWith('#')
				? `[${JSON.stringify(s)}]`
				: pathPattern([pathSegment(s)]).slice(1)
		)
		.join('')}`;

/**
 * Returns the hints with each key that names a block (`$.blocks.sales`, `$.blocks["#over-time"].city`)
 * turned into the block's place (`$.blocks[3].value`, `$.blocks[5].rows.city`); the hints themselves
 * where none does. A name no block has stays as it was, reaching nothing.
 */
export function placeBlockHints(hints: Hints, doc: MarkdownDoc): Hints {
	const placed = namedKeys(hints, doc);
	if (!placed.size) return hints;
	const out = { ...hints };
	for (const [key, at] of placed) {
		delete out[key];
		out[at] = { ...out[at], ...hints[key] };
	}
	return out;
}

/**
 * Maps each key of the hints that names a block to the key at its place: `$.blocks.sales` →
 * `$.blocks[3].value`. The keys that name no block, or one the file doesn't have, aren't in it.
 */
function namedKeys(hints: Hints, doc: MarkdownDoc): Map<string, string> {
	const out = new Map<string, string>();
	for (const key of Object.keys(hints)) {
		const segments = parsePattern(key);
		const name = segments?.[0] === 'blocks' ? segments[1] : undefined;
		if (!segments || !name || name === '*' || /^\d+$/.test(name)) continue;
		const i = blockNames(doc).places.get(name);
		if (i === undefined) continue;
		const field = fieldOf(doc, i);
		const rest = segments.slice(2);
		if (rest[0] === field) rest.shift();
		out.set(key, patternOf(['blocks', i, field, ...rest]));
	}
	return out;
}

/**
 * Finds the pattern to write an edit at, for an edit the viewer made at a block's place: the key the
 * hints already give it under (a name, or the place itself) when there is one, so a hint taken off
 * leaves that key; else the block's name, which editing the text can't move.
 */
export function blockEditPattern(
	pattern: string,
	hints: Hints,
	doc: MarkdownDoc
): string {
	for (const [key, at] of namedKeys(hints, doc)) if (at === pattern) return key;
	return pattern in hints ? pattern : nameBlockPattern(pattern, doc);
}

/**
 * Turns a pattern at a block's place (`$.blocks[3].value[].city`) into one by the block's name
 * (`$.blocks.sales[].city`), for writing to the hints; the pattern as it was when the block has none.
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
