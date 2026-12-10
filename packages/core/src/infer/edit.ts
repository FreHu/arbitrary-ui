// Changes one value in a document's text: the cell of a CSV or a markdown table, a value of a JSON
// file, or one of those inside a markdown file's block of data. The text stays the document: only
// the value's own characters change, in its format's spelling (a CSV field quoted where it must be),
// and the text is read again to prove that nothing else in the document moved.
import type { Path } from './aui';
import { delimitedLayout } from './formats/csv';
import { delimitedField } from './formats/csv-field';
import { queried } from './as-shown';
import { isPlainObject, valueAt } from './guards';
import { stringify } from './json';
import { valueRange, type TextFormat, type TextRange } from './locate';
import { fenceCode, MarkdownDoc } from './markdown';
import { parseResponse } from './wire';

/**
 * Says why a value can't be changed in the text:
 * - `format`: values of this format aren't written yet (YAML, TOML, XML, a log);
 * - `place`: the text holds no such value by itself (a computed column, a row shorter than the header, JSON inside a string);
 * - `broke`: with the change the text would read as another document (rows or fields gone or added).
 */
export type EditRefusal = 'format' | 'place' | 'broke';

export type TextEdit =
	| {
			text: string;
			/** Says where the new characters sit in `text`: what a host replaces, and no more. */
			range: TextRange;
			/** Holds the characters they replaced. */
			was: string;
			refused?: undefined;
	  }
	| {
			refused: EditRefusal;
			text?: undefined;
			range?: undefined;
			was?: undefined;
	  };

/** Tells whether the characters around `r` are the quotes of a quoted value. */
const quoted = (text: string, r: TextRange) =>
	text[r.start - 1] === '"' && text[r.end] === '"';

/** Matches what a JSON file writes bare: a number, true, false or null. */
const JSON_BARE =
	/^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?|true|false|null)$/;

/** Gives the characters that write `written` in place of the JSON value at `r`, and the range they replace. */
function jsonWrite(
	text: string,
	r: TextRange,
	written: string
): [TextRange, string] {
	// Inside a string's quotes: the text, escaped as JSON escapes it.
	if (quoted(text, r)) return [r, stringify(written).slice(1, -1)];
	// A number, true, false or null stays bare when the new value is one too; anything else is a string.
	return [
		r,
		JSON_BARE.test(written.trim()) ? written.trim() : stringify(written)
	];
}

/** Gives the characters that write `written` as the CSV field at `r`: quoted as the field was, or where it has to be. */
function csvWrite(
	text: string,
	r: TextRange,
	written: string,
	delimiter: string
): [TextRange, string] {
	if (quoted(text, r)) return [r, written.replaceAll('"', '""')];
	return [r, delimitedField(written, delimiter)];
}

/** Gives the characters that write `written` as a markdown table's cell: a pipe escaped, a line break a space. */
const markdownWrite = (written: string) =>
	written.replace(/\r?\n/g, ' ').replace(/(?<!\\)\|/g, '\\|');

/** Replaces `r` in `text`. */
const spliced = (text: string, r: TextRange, by: string): TextEdit => ({
	text: text.slice(0, r.start) + by + text.slice(r.end),
	range: { start: r.start, end: r.start + by.length },
	was: text.slice(r.start, r.end)
});

/** Changes the value at `path` in `text`, read as `format`, without proving the result (see editValue). */
function written(
	text: string,
	path: Path,
	to: string,
	format: TextFormat
): TextEdit {
	if (format === 'markdown') {
		// A block of data: the value inside its code, changed as a file of its language is.
		if (path[0] === 'blocks' && path[2] === 'value') {
			const fence = fenceCode(text, Number(path[1]));
			if (!fence) return { refused: 'place' };
			const { code, format: inner } = fence;
			const edit = written(
				text.slice(code.start, code.end),
				path.slice(3),
				to,
				inner
			);
			if (edit.refused) return edit;
			return {
				text: text.slice(0, code.start) + edit.text + text.slice(code.end),
				range: {
					start: edit.range.start + code.start,
					end: edit.range.end + code.start
				},
				was: edit.was
			};
		}
		// A table's cell, and nothing else of a markdown file: its text is edited as text.
		if (path[0] !== 'blocks' || path[2] !== 'rows' || path.length !== 5)
			return { refused: 'place' };
		const r = valueRange(text, path, 'markdown');
		return r ? spliced(text, r, markdownWrite(to)) : { refused: 'place' };
	}
	if (format !== 'json' && format !== 'csv') return { refused: 'format' };
	const r = valueRange(text, path, format);
	if (!r) return { refused: 'place' };
	const [range, by] =
		format === 'json'
			? jsonWrite(text, r, to)
			: csvWrite(text, r, to, delimitedLayout(text, { rows: 1 }).delimiter);
	return spliced(text, range, by);
}

/**
 * Tells whether two documents hold the same things in the same places, whatever their values: the
 * same fields in each object, as many items in each list, a markdown file's blocks of the same kinds
 * with their tables and data alike. The value at `at` may be there in one and not in the other: an
 * emptied CSV cell is a field the row no longer has.
 */
function sameLayout(a: unknown, b: unknown, at: Path | undefined): boolean {
	if (a instanceof MarkdownDoc || b instanceof MarkdownDoc) {
		if (!(a instanceof MarkdownDoc) || !(b instanceof MarkdownDoc))
			return false;
		if (a.blocks.length !== b.blocks.length) return false;
		return a.blocks.every((x, i) => {
			const y = b.blocks[i];
			const inside =
				at?.[0] === 'blocks' && at[1] === i ? at.slice(3) : undefined;
			if (x.kind === 'table' && y.kind === 'table')
				return sameLayout(x.rows, y.rows, inside);
			if (x.kind === 'data' && y.kind === 'data')
				return sameLayout(x.value, y.value, inside);
			return x.kind === y.kind;
		});
	}
	if (Array.isArray(a) || Array.isArray(b)) {
		if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
			return false;
		return a.every((v, i) =>
			sameLayout(v, b[i], at?.[0] === i ? at.slice(1) : undefined)
		);
	}
	if (!isPlainObject(a) || !isPlainObject(b))
		return !isPlainObject(a) && !isPlainObject(b);
	// The changed value itself may be a field the item has no more, or has anew.
	const own = at?.length === 1 ? String(at[0]) : undefined;
	const keys = (o: Record<string, unknown>) =>
		Object.keys(o).filter((k) => k !== own);
	const ka = keys(a);
	const kb = keys(b);
	if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
	return ka.every((k) =>
		sameLayout(a[k], b[k], at && String(at[0]) === k ? at.slice(1) : undefined)
	);
}

/**
 * Changes the value at `path` in a document's text to `to`, the value as written (`20.03.2024`, not
 * a date): the text with that value's characters replaced, the rest as it was. `name` is the file's,
 * as the text was read by (parseResponse). Refused where the text has no such value, its format
 * isn't written yet, or the result would read as another document: a quote that swallows the rest
 * of a CSV, a row gone. Other values may read differently after it, as they would had the file been
 * written so: a word among a CSV column's numbers makes the column text.
 */
export function editValue(
	text: string,
	path: Path,
	to: string,
	format: TextFormat,
	name?: string
): TextEdit {
	const edit = written(text, path, to, format);
	if (edit.refused) return edit;
	let before: unknown;
	try {
		before = parseResponse(text, name).value;
	} catch {
		return { refused: 'place' };
	}
	// A row, a list or an object is its values: each is changed by itself.
	const held = valueAt(queried(before), path);
	if (typeof held === 'object' && held !== null) return { refused: 'place' };
	if (edit.text === text) return edit;
	let after: unknown;
	try {
		after = parseResponse(edit.text, name).value;
	} catch {
		return { refused: 'broke' };
	}
	return sameLayout(before, after, path) ? edit : { refused: 'broke' };
}
