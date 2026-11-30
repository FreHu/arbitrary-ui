// Lets options reach a markdown file's data by a name rather than by its place among the blocks:
// ` ```csv #sales ` is `$.blocks.sales`, `[Timings](timings.csv "embed")` is `$.blocks.timings`,
// the first table or data block under `## Over time` is
// `$.blocks["#over-time"]`. A place (`$.blocks[3].value`) moves whenever the text above it
// gains a paragraph; a name doesn't. The viewer still walks the blocks by place, so names are
// turned into places when the options are read, and places back into names when the view is saved.
import {
	EACH,
	parsePattern,
	pathPattern,
	type AuiOptions,
	type Path
} from './aui';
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

/**
 * Writes each of a document's headings' anchors, in order, as GitHub does: a repeated one gets a
 * number from its second on (`install`, `install-1`, `install-2`), past any another heading already
 * took. Links into the file name the second "Install" by `#install-1`.
 */
export function headingAnchors(texts: readonly string[]): string[] {
	const counts = new Map<string, number>();
	return texts.map((text) => {
		const base = headingAnchor(text);
		let anchor = base;
		while (counts.has(anchor)) {
			const n = (counts.get(base) ?? 0) + 1;
			counts.set(base, n);
			anchor = `${base}-${n}`;
		}
		counts.set(anchor, 0);
		return anchor;
	});
}

interface BlockNames {
	/** Finds a block's place by its fence's name or `#` and its heading's anchor. */
	places: Map<string, number>;
	/** Gives the name Save to options writes for the block at a place: its own, else its heading's. */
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
		if (b.kind === 'text') return;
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

/** Holds the field a block's data sits in: a table's rows, a data block's or an embedded file's value. */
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
 * Returns the options with each key that names a block (`$.blocks.sales`, `$.blocks["#over-time"].city`)
 * turned into the block's place (`$.blocks[3].value`, `$.blocks[5].rows.city`); the options themselves
 * where none does. A name no block has stays as it was, reaching nothing.
 */
export function placeBlockOptions(
	auiOptions: AuiOptions,
	doc: MarkdownDoc
): AuiOptions {
	const placed = namedKeys(auiOptions, doc);
	if (!placed.size) return auiOptions;
	const out = { ...auiOptions };
	for (const [key, at] of placed) {
		delete out[key];
		out[at] = { ...out[at], ...auiOptions[key] };
	}
	return out;
}

/**
 * Maps each key of the options that names a block to the key at its place: `$.blocks.sales` →
 * `$.blocks[3].value`. The keys that name no block, or one the file doesn't have, aren't in it.
 */
function namedKeys(
	auiOptions: AuiOptions,
	doc: MarkdownDoc
): Map<string, string> {
	const out = new Map<string, string>();
	for (const key of Object.keys(auiOptions)) {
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
 * options already give it under (a name, or the place itself) when there is one, so an option taken off
 * leaves that key; else the block's name, which editing the text can't move.
 */
export function blockEditPattern(
	pattern: string,
	auiOptions: AuiOptions,
	doc: MarkdownDoc
): string {
	for (const [key, at] of namedKeys(auiOptions, doc))
		if (at === pattern) return key;
	return pattern in auiOptions ? pattern : nameBlockPattern(pattern, doc);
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
