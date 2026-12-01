// Names a markdown file's places by the headings they sit under ("Install › Windows"), for
// where a path alone (`$.blocks[108].text[2]`) tells a reader nothing. The paths stay as they
// are: options and queries name places by them.
import type { Path } from '../aui';
import {
	markdownHeadings,
	markdownParts,
	type MarkdownDoc,
	type MarkdownHeading,
	type MarkdownPart
} from '../markdown';

/**
 * Finds the heading `path` sits under, by its place in `markdownHeadings`; -1 before the first one or
 * outside the blocks (the front matter). `offset` is where in a text block's text, for a path to
 * the whole block (a search matches its text); else its start.
 */
export function headingIndexAt(
	doc: MarkdownDoc,
	path: Path,
	offset?: number
): number {
	if (path[0] !== 'blocks' || typeof path[1] !== 'number') return -1;
	const block = path[1];
	const headings = markdownHeadings(doc);
	const part = path[2] === 'text' ? path[3] : undefined;
	/** Past this heading, the place comes before it. */
	const after = (h: MarkdownHeading) => {
		if (h.block !== block) return h.block > block;
		if (path[2] !== 'text') return true;
		if (typeof part === 'number') return h.part > part;
		return h.start > (offset ?? 0);
	};
	let lo = 0;
	let hi = headings.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (after(headings[mid])) hi = mid;
		else lo = mid + 1;
	}
	return lo - 1;
}

/**
 * Finds the document's title: its one level-1 heading, when it comes first and others follow. Names
 * leave it out, as every place is under it.
 */
export function titleIndex(headings: MarkdownHeading[]): number {
	if (headings.length < 2 || headings[0].level !== 1) return -1;
	return headings.some((h, i) => i > 0 && h.level === 1) ? -1 : 0;
}

/** Lists the heading at `i` and those it sits under, outermost first, the title left out but alone. */
export function headingTrail(
	headings: MarkdownHeading[],
	i: number
): MarkdownHeading[] {
	if (i < 0) return [];
	const title = titleIndex(headings);
	const trail = [headings[i]];
	for (let j = i - 1; j >= 0; j--)
		if (headings[j].level < trail[0].level && j !== title)
			trail.unshift(headings[j]);
	return trail;
}

/** Names a place by its headings: `Install › Windows`. */
export const SECTION_SEPARATOR = ' › ';

/**
 * Returns the section a place is in, by its headings ("10:49:37 · clone test ticket › Result"), or
 * undefined above the first heading.
 */
export function markdownSection(
	doc: MarkdownDoc,
	path: Path,
	offset?: number
): string | undefined {
	const trail = headingTrail(
		markdownHeadings(doc),
		headingIndexAt(doc, path, offset)
	);
	return trail.length
		? trail.map((h) => h.text).join(SECTION_SEPARATOR)
		: undefined;
}

/**
 * Finds the text block's element at `path` (`['blocks', 2, 'text', 1]`), or at `offset` in a block's
 * text for a path to the whole block.
 */
export function markdownPartAt(
	doc: MarkdownDoc,
	path: Path,
	offset?: number
): MarkdownPart | undefined {
	if (path[0] !== 'blocks' || path[2] !== 'text') return undefined;
	const parts = markdownParts(doc)[Number(path[1])];
	if (!parts) return undefined;
	if (typeof path[3] === 'number') return parts[path[3]];
	if (offset === undefined) return undefined;
	return parts.find((p) => offset >= p.start && offset < p.end);
}

/**
 * Finds where a search's match lies in a text block's text: the hit's text is the whole value or the
 * part around its first match.
 */
export function matchOffset(
	whole: string,
	hit: { text: string; ranges: [number, number][]; cutStart?: boolean }
): number | undefined {
	const first = hit.ranges[0]?.[0] ?? 0;
	if (!hit.cutStart) return first;
	const at = whole.indexOf(hit.text);
	return at < 0 ? undefined : at + first;
}
