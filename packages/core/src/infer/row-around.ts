// Finds the row an edit is in: what has to stand unchanged for the edit to go on with it when the text changes
// (text-shift.ts). The same status or small number stands in many rows, so the value alone names none.
import { stringify } from './json';
import {
	locate,
	pathAt,
	type TextFormat,
	type TextRange,
	type TextReading
} from './locate';
import { fenceCode, markdownLayout } from './markdown';

const moved = (r: TextRange, by: number): TextRange => ({
	start: r.start + by,
	end: r.end + by
});

const inside = (r: TextRange, whole: TextRange | undefined) =>
	!!whole && whole.start <= r.start && r.end <= whole.end;

/** Gives the lines `r` is on, without the last one's end. */
function linesOf(text: string, r: TextRange): TextRange {
	const end = text.indexOf('\n', r.end);
	return {
		start: text.lastIndexOf('\n', r.start - 1) + 1,
		end: end < 0 ? text.length : end
	};
}

/** Gives a place in `r` that reads as its value: past the quote or bracket it starts with. */
const within = (r: TextRange) => Math.min(r.start + 1, r.end);

/**
 * Finds the row the value or key at `r` of the text is in: the item of the outermost list it is in, as an item
 * inside that may stand in others too. In no list it is the field alone, whose keys name it (keysAround). In
 * markdown: a table's row, an element of text, a block of data's item or the whole block, the front matter.
 */
export function rowAround(
	text: string,
	r: TextRange,
	format: TextFormat,
	reading?: TextReading
): TextRange {
	const row =
		format === 'markdown'
			? markdownRow(text, r)
			: (dataRow(text, r, format, reading) ?? linesOf(text, r));
	return {
		start: Math.min(r.start, row.start),
		end: Math.max(r.end, row.end)
	};
}

function dataRow(
	text: string,
	r: TextRange,
	format: TextFormat,
	reading?: TextReading
): TextRange | undefined {
	const path = pathAt(text, within(r), format, reading);
	if (!path.length) return undefined;
	const item = path.findIndex((k) => typeof k === 'number');
	return locate(
		text,
		item < 0 ? path : path.slice(0, item + 1),
		format,
		reading
	);
}

function markdownRow(text: string, r: TextRange): TextRange {
	const { frontMatter, blocks } = markdownLayout(text);
	if (inside(r, frontMatter)) return frontMatter!;
	const i = blocks.findIndex((b) => inside(r, b.range));
	const fence = i < 0 ? undefined : fenceCode(text, i);
	if (fence && inside(r, fence.code)) {
		const { code, format } = fence;
		const own = moved(r, -code.start);
		const data = text.slice(code.start, code.end);
		const listed = pathAt(data, within(own), format).some(
			(k) => typeof k === 'number'
		);
		const row = listed && dataRow(data, own, format);
		return row ? moved(row, code.start) : blocks[i].range;
	}
	const { rows = [], parts = [] } = blocks[i] ?? {};
	return [...rows, ...parts].find((x) => inside(r, x)) ?? linesOf(text, r);
}

/** Writes the keys on the way to the value at `r`, an item of a list as any: where they differ, it is another field. */
export const keysAround = (
	text: string,
	r: TextRange,
	format: TextFormat,
	reading?: TextReading
): string =>
	stringify(
		pathAt(text, within(r), format, reading).map((k) =>
			typeof k === 'number' ? 0 : k
		)
	);
