// Writes masked values over their own places in the text as written, the rest kept byte for byte: a markdown
// file's front matter, table cells and data blocks, for what prints or shows the text itself (a comparison of
// two texts), and a CSV's cells; masked-values.ts does so for JSON and YAML. as-shown.ts decides what is masked.
import type { Path } from './aui';
import { isPlainObject } from './guards';
import { delimiterOf, tableText } from './formats/csv';
import { delimitedField } from './formats/csv-field';
import {
	csvValueRanges,
	locate,
	valueRange,
	type TextRange,
	type TextReading
} from './locate';
import type { MarkdownDoc } from './markdown';
import { REDACTED } from './values/mask';

/**
 * Writes over `text`, markdown file `doc` as written, each value masking changed in `shown`: over the
 * value alone where the text has its exact place, else over its whole lines, so nothing masked is
 * left in the clear.
 */
export const writtenMasked = (
	text: string,
	doc: MarkdownDoc,
	shown: MarkdownDoc
): string => writtenOver(text, changes(doc, shown));

/** Holds a value the masks changed: its place in the document, and what it reads masked. */
interface Change {
	path: Path;
	value: unknown;
}

/** Adds to `out` each value masking changed between `a` and `b`, which sit at `path`. */
function walk(a: unknown, b: unknown, path: Path, out: Change[]) {
	if (a === b) return;
	const both =
		(Array.isArray(a) && Array.isArray(b))
		|| (isPlainObject(a) && isPlainObject(b));
	if (!both) {
		out.push({ path, value: b });
		return;
	}
	for (const k of Object.keys(a as object))
		walk(
			(a as Record<string, unknown>)[k],
			(b as Record<string, unknown>)[k],
			[...path, Array.isArray(a) ? Number(k) : k],
			out
		);
}

/**
 * Writes over `text`, a CSV that reads as `value`, each cell masking changed in `shown`, in quotes where the cell
 * has them. Undefined where a changed value has no cell of its own: an item of a list in one.
 */
export function maskedCells(
	text: string,
	value: unknown,
	shown: unknown,
	reading: TextReading
): string | undefined {
	const found: Change[] = [];
	walk(value, shown, [], found);
	const rangeOf = csvValueRanges(text, reading);
	const lead = tableText(text);
	const delimiter = lead.sep ?? delimiterOf(lead.input);
	const edits: Written[] = [];
	for (const { path, value: mask } of found) {
		const r = rangeOf(path);
		if (!r || typeof mask !== 'string') return undefined;
		const quoted = text[r.start - 1] === '"' && text[r.end] === '"';
		edits.push({
			...r,
			by: quoted ? mask.replaceAll('"', '""') : delimitedField(mask, delimiter)
		});
	}
	return withWritten(text, edits);
}

/** Holds what to write over a range of a text. */
export interface Written extends TextRange {
	by: string;
}

/** Writes each of `edits` over its place in `text`; undefined where two overlap. */
export function withWritten(
	text: string,
	edits: Written[]
): string | undefined {
	edits.sort((a, b) => a.start - b.start);
	const out: string[] = [];
	let at = 0;
	for (const { start, end, by } of edits) {
		if (start < at) return undefined;
		out.push(text.slice(at, start), by);
		at = end;
	}
	return out.join('') + text.slice(at);
}

/** Lists the values masking changed in a markdown file, by their paths in it. */
function changes(doc: MarkdownDoc, shown: MarkdownDoc): Change[] {
	const out: Change[] = [];
	walk(doc.frontMatter, shown.frontMatter, ['frontMatter'], out);
	doc.blocks.forEach((block, i) => {
		const masked = shown.blocks[i];
		if (block === masked) return;
		if (block.kind === 'data' && masked.kind === 'data')
			walk(block.value, masked.value, ['blocks', i, 'value'], out);
		else if (block.kind === 'table' && masked.kind === 'table')
			walk(block.rows, masked.rows, ['blocks', i, 'rows'], out);
		else out.push({ path: ['blocks', i], value: REDACTED });
	});
	return out;
}

/** Holds text to write over a range of the original. */
interface Edit extends TextRange {
	text: string;
	/** Holds what its value shows as, for a whole line written over: two that differ still differ. */
	mask: string;
}

/**
 * Writes each change over its value in `text`; where the text has no range of the value alone, over
 * each whole line of the part locate finds (the whole text where it finds none).
 */
function writtenOver(text: string, found: Change[]): string {
	const edits: Edit[] = found.map(({ path, value }) => {
		const exact = valueRange(text, path, 'markdown');
		const shown = typeof value === 'string' ? value : REDACTED;
		if (exact) return { ...exact, text: shown, mask: shown };
		const near = locate(text, path, 'markdown') ?? {
			start: 0,
			end: text.length
		};
		return redactedLines(text, near, shown);
	});
	edits.sort((a, b) => a.start - b.start || b.end - a.end);
	// Overlapping edits (a cell's value inside its row's lines) become the lines that hold them both.
	const merged: Edit[] = [];
	for (const e of edits) {
		const last = merged.at(-1);
		if (last && e.start < last.end)
			merged[merged.length - 1] = redactedLines(
				text,
				{ start: last.start, end: Math.max(last.end, e.end) },
				`${last.mask} ${e.mask}`
			);
		else merged.push(e);
	}
	let out = text;
	for (const e of merged.reverse())
		out = out.slice(0, e.start) + e.text + out.slice(e.end);
	return out;
}

/** Makes an edit that writes `mask` over each line `r` touches, keeping the line breaks. */
function redactedLines(text: string, r: TextRange, mask: string): Edit {
	const start = text.lastIndexOf('\n', r.start - 1) + 1;
	const next = text.indexOf('\n', Math.max(r.end - 1, start));
	const end = next < 0 ? text.length : next;
	const lines = text.slice(start, end).split('\n');
	return {
		start,
		end,
		mask,
		text: lines.map((l) => mask + (l.endsWith('\r') ? '\r' : '')).join('\n')
	};
}
