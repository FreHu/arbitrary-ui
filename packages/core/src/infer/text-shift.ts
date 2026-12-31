// Finds where a place in a text went when the text changed: an edit started on one text is written into
// another, which an agent or an editor changed meanwhile. Only a place that is certain is given: a guess
// would write over another row.
import { sharedEnd, sharedStart } from './shared-ends';
import type { TextRange } from './locate';

/**
 * Describes how a text differs from an earlier one, as one change: what ends by `before` is where it was too,
 * and what starts from `after` is `by` further on. Between them is what changed. What is both could stand on
 * either side of it: of a line added beside one just like it, nobody can tell which is new.
 */
export interface TextShift {
	before: number;
	after: number;
	by: number;
}

/** Compares two texts from both ends; undefined where they are the same. */
export function shiftBetween(from: string, to: string): TextShift | undefined {
	if (from === to) return undefined;
	const shorter = Math.min(from.length, to.length);
	return {
		before: sharedStart(from, to, shorter),
		after: from.length - sharedEnd(from, to, shorter),
		by: to.length - from.length
	};
}

/** Says how far `r` moved: none, or the shift's `by`; undefined where it changed, or where either could be. */
export function movedBy(r: TextRange, shift: TextShift): number | undefined {
	const before = r.end <= shift.before;
	const after = r.start >= shift.after;
	if (before && after && shift.by) return undefined;
	if (before) return 0;
	return after ? shift.by : undefined;
}

/** Gives a character beside a place, a line's end for the text's own. */
const beside = (c: string | undefined) =>
	c === undefined || c === '\r' ? '\n' : c;

/** Matches what may follow a bracket that closes an item: a comma goes there once another item does. */
const AFTER_ITEM = /^[\s,\]}]?$/;

/** Holds a place in a text, and the row it is in (rowAround), where that is known. */
export interface PlaceInRow extends TextRange {
	row?: TextRange;
}

/**
 * Finds where `r` of the text `from` is in `to`: its row, or it alone without one, wholly before or after
 * what changed, with the same characters in it and beside it. Undefined where that isn't certain.
 */
export function rangeAfter(
	r: PlaceInRow,
	from: string,
	to: string,
	shift = shiftBetween(from, to)
): TextRange | undefined {
	if (!shift) return { start: r.start, end: r.end };
	const { start, end } = r.row ?? r;
	const by = movedBy({ start, end }, shift);
	if (by === undefined) return undefined;
	const [next, nextNow] = [from[end], to[end + by]];
	const closed =
		end > start
		&& '}]'.includes(from[end - 1])
		&& AFTER_ITEM.test(next ?? '')
		&& AFTER_ITEM.test(nextNow ?? '');
	// A digit put before the `1` it touches makes another number of it.
	const same =
		beside(from[start - 1]) === beside(to[start + by - 1])
		&& (closed || beside(next) === beside(nextNow));
	return same && to.slice(start + by, end + by) === from.slice(start, end)
		? { start: r.start + by, end: r.end + by }
		: undefined;
}

/**
 * Puts a change made on the text `of` into `text`, which may be another by now, and returns the new text.
 * Returns undefined where its place isn't certain (rangeAfter) or doesn't hold `was`: write nothing then.
 */
export function changedText(
	change: PlaceInRow & { text: string; was: string; of: string },
	text: string
): string | undefined {
	const at = rangeAfter(change, change.of, text);
	if (!at || text.slice(at.start, at.end) !== change.was) return undefined;
	return text.slice(0, at.start) + change.text + text.slice(at.end);
}

/** Holds a place as its line, from 0, and the characters before it there: the same whatever ends the lines. */
export interface LinePlace {
	line: number;
	character: number;
}

/** Finds the line the place at `offset` is on, for a program that holds the text with other line ends. */
export function linePlace(text: string, offset: number): LinePlace {
	let line = 0;
	let start = 0;
	for (const m of text.slice(0, offset).matchAll(/\r\n?|\n/g)) {
		line++;
		start = m.index + m[0].length;
	}
	return { line, character: offset - start };
}

/** Writes every line end as `\n`. */
export const plainLineEnds = (text: string) =>
	text.includes('\r') ? text.replace(/\r\n?/g, '\n') : text;

/** Gives the place in `text` that is at `offset` with its line ends written as `\n` (plainLineEnds). */
export function writtenOffset(text: string, offset: number): number {
	if (!text.includes('\r')) return offset;
	let at = 0;
	for (let n = 0; n < offset && at < text.length; n++)
		at += text.startsWith('\r\n', at) ? 2 : 1;
	return at;
}

/**
 * Sums a text up in a few characters, for two programs to tell whether they hold the same one without
 * sending it. Line ends don't count: an editor may hold a file's mixed ones as one kind, so a place in one is
 * found in the other by its line (linePlace), not by its offset.
 */
export function textMark(text: string): string {
	const t = plainLineEnds(text);
	// FNV-1a: fast, and no two texts an edit apart are alike but by a chance of one in four billion.
	let h = 0x811c9dc5;
	for (let i = 0; i < t.length; i++)
		h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
	return `${t.length}:${(h >>> 0).toString(36)}`;
}
