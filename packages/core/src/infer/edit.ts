// Changes one value in a document's text: the cell of a CSV or a markdown table, a value of a JSON
// file or of a JSON lines record, or one of those inside a markdown file's block of data. The text stays the document: only
// the value's own characters change, in its format's spelling (a CSV field quoted where it must be),
// and the text is read again to prove that nothing else in the document moved.
import type { Path } from './aui';
import { delimitedLayout, fieldIndex, type LaidRow } from './formats/csv';
import { blockPath, blocksOf, shiftedRow } from './formats/csv-blocks';
import { bracketedOf, bracketedPath } from './formats/csv-bracketed';
import { readsAsGrid } from './formats/csv-grid';
import { sectionRow, sectionsOf } from './formats/csv-sections';
import { delimitedField } from './formats/csv-field';
import { queried } from './as-shown';
import { unwrap } from './shape';
import { isPlainObject, valueAt } from './guards';
import { isDateText } from './values/date-text';
import { stringify } from './json';
import {
	fieldAdded,
	JSON_BARE,
	jsonScalar,
	listAround,
	type Change
} from './json-layout';
import {
	isJson,
	tableCells,
	valueRange,
	type JsonFormat,
	type TextFormat,
	type TextReading,
	type TextRange
} from './locate';
import { fenceCode, markdownLayout, MarkdownDoc } from './markdown';
import { parseResponse } from './wire';

/**
 * Says why a value can't be changed in the text:
 * - `format`: values of this format aren't written yet (YAML, TOML, XML, a log that isn't JSON lines);
 * - `place`: the text holds no such value by itself, and has no place to write one (a computed column, a column the header lacks, JSON inside a string);
 * - `broke`: with the change the text would read as another document (rows or fields gone or added);
 * - `totals`: it would, as a CSV's last row is told from its items by adding them up alone, and no longer would;
 * - `taken`: the table has a column of that name;
 * - `item`: it is one of a list packed into a cell (`gift;priority`), which is changed whole.
 */
export type EditRefusal =
	| 'format'
	| 'place'
	| 'broke'
	| 'totals'
	| 'taken'
	| 'item';

export type TextEdit =
	| {
			text: string;
			/** Says where the new characters sit in `text`: what a host replaces, and no more. */
			range: TextRange;
			/** Holds the characters they replaced. */
			was: string;
			/** Says that text is now where numbers or dates were. */
			toText?: MadeText;
			refused?: undefined;
	  }
	| {
			refused: EditRefusal;
			text?: undefined;
			range?: undefined;
			was?: undefined;
	  };

/** Says what a change made text, and whether of the value itself, or of the others of its column. */
export interface MadeText {
	was: 'numbers' | 'dates';
	others?: true;
}

/** Tells whether the characters around `r` are the quotes of a quoted value. */
const quoted = (text: string, r: TextRange) =>
	text[r.start - 1] === '"' && text[r.end] === '"';

/** Gives the characters that write `written` in place of the JSON value at `r`, which `path` names, and the range they replace. */
function jsonWrite(
	text: string,
	r: TextRange,
	path: Path,
	written: string,
	format: JsonFormat
): [TextRange, string] {
	// Inside a string's quotes: the text, escaped as JSON escapes it.
	if (quoted(text, r)) return [r, stringify(written).slice(1, -1)];
	// A number, true, false or null stays bare when the new value is one too; anything else is a string. A null is
	// of no kind itself: the others of its column tell.
	const list =
		text.slice(r.start, r.end) === 'null'
			? listAround(text, path, format)
			: undefined;
	return [r, jsonScalar(written, list, path.at(-1))];
}

/** Matches a number as a JSON file writes one. */
const JSON_NUMBER = /^-?\d/;

/**
 * Tells whether `to` written over the value at `path` turns a number of a JSON file into text: what reads the file
 * may count on a number there.
 */
export function numberTurnsText(
	text: string,
	path: Path,
	to: string,
	format: TextFormat,
	reading: TextReading = {}
): boolean {
	if (format === 'markdown' && path[0] === 'blocks' && path[2] === 'value') {
		const fence = fenceCode(text, Number(path[1]));
		return (
			!!fence
			&& numberTurnsText(
				text.slice(fence.code.start, fence.code.end),
				path.slice(3),
				to,
				fence.format
			)
		);
	}
	const r = isJson(format)
		? valueRange(text, path, format, reading)
		: undefined;
	return (
		!!r
		&& !quoted(text, r)
		&& JSON_NUMBER.test(text.slice(r.start, r.end))
		&& !JSON_BARE.test(to.trim())
	);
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

/**
 * Reads the value at `path` as written in the text, for a field that edits it to start from: a CSV
 * field without its quotes, a JSON string without its escapes, a markdown table's cell with its
 * pipes as typed; a number as its digits (`10.50`). Empty for a value the text leaves out that can be
 * written. Undefined where editValue would refuse.
 */
export function writtenValue(
	text: string,
	path: Path,
	format: TextFormat,
	name?: string,
	reading: TextReading = {}
): string | undefined {
	if (format === 'markdown' && path[0] === 'blocks' && path[2] === 'value') {
		const fence = fenceCode(text, Number(path[1]));
		return (
			fence
			&& writtenValue(
				text.slice(fence.code.start, fence.code.end),
				path.slice(3),
				fence.format
			)
		);
	}
	const r =
		isJson(format) || format === 'csv' || format === 'markdown'
			? valueRange(text, path, format, reading)
			: undefined;
	// Nothing written there: empty where a value can be written, as editValue finds out.
	if (!r)
		return editValue(text, path, '0', format, name, reading).refused
			? undefined
			: '';
	const held = text.slice(r.start, r.end);
	if (format === 'markdown')
		return path.length === 5 ? held.replaceAll('\\|', '|') : undefined;
	// A row, a list or an object is its values, and so is one written inside a text.
	const isText = quoted(text, r);
	if (isJson(format) && !isText && /^[[{]/.test(held)) return undefined;
	// So is a CSV's line, but for a detail before the table: its name leads to its one value.
	if (
		format === 'csv'
		&& path.length < 2
		&& editValue(text, path, '0', format, name, reading).refused
	)
		return undefined;
	if (!isText) return held;
	if (!isJson(format)) return held.replaceAll('""', '"');
	const said = JSON.parse(`"${held}"`) as string;
	return unwrap(said) === said ? said : undefined;
}

/** Gives the characters that write `written` as a markdown table's cell: a pipe escaped, a line break a space. */
export const markdownWrite = (written: string) =>
	written.replace(/\r?\n/g, ' ').replace(/(?<!\\)\|/g, '\\|');

/** Replaces `r` in `text`. */
export const spliced = (text: string, r: TextRange, by: string): TextEdit => ({
	text: text.slice(0, r.start) + by + text.slice(r.end),
	range: { start: r.start, end: r.start + by.length },
	was: text.slice(r.start, r.end)
});

/** Makes the changes in `text` as one edit, over all that lies from the first to the last. */
export function withChanges(text: string, changes: Change[]): TextEdit {
	const sorted = [...changes].sort((a, b) => a.start - b.start);
	const { start } = sorted[0];
	const { end } = sorted.at(-1)!;
	let by = '';
	let at = start;
	for (const c of sorted) {
		by += text.slice(at, c.start) + c.by;
		at = c.end;
	}
	return spliced(text, { start, end }, by);
}

/**
 * Finds the CSV row `path` names, with its columns' names and the path past it: a row of a
 * statement's table (sectionsOf), of one of several tables (blocksOf), of the table under details, or
 * of the file.
 */
function addedRow(
	text: string,
	path: Path,
	header?: boolean
):
	| { row: LaidRow; names: string[]; delimiter: string; rest: Path }
	| undefined {
	const sections = sectionsOf(text);
	if (sections) {
		const found = sectionRow(sections, path);
		return found && { ...found, delimiter: sections.delimiter };
	}
	const bracketed = bracketedOf(text);
	if (bracketed) {
		// A table section's row, moved to its place in the file; a record or a list has none to add to.
		const at = bracketedPath(bracketed, path);
		if (!at || 'range' in at) return undefined;
		const { section, inner } = at;
		const found = addedRow(
			text.slice(section.start, section.end),
			inner,
			header
		);
		return found && { ...found, row: shiftedRow(found.row, section.start) };
	}
	const blocks = blocksOf(text);
	if (blocks) {
		// A table's text read as a CSV of its own, its row moved to its place in the file.
		const at = blockPath(text, blocks, path);
		if (!at || 'title' in at) return undefined;
		const { block, inner } = at;
		const found = addedRow(text.slice(block.start, block.end), inner, header);
		return found && { ...found, row: shiftedRow(found.row, block.start) };
	}
	const first = delimitedLayout(text, { rows: 1 }, header);
	// Details written before the table: its rows sit under a field of their own.
	const at =
		first.table !== undefined && path[0] === first.table ? path.slice(1) : path;
	if (typeof at[0] !== 'number') return undefined;
	const { rows, names, delimiter } = delimitedLayout(
		text,
		{ rows: at[0] + 1 },
		header
	);
	const row = rows[at[0]];
	return row && { row, names, delimiter, rest: at.slice(1) };
}

/**
 * Writes a field a CSV's row leaves out, at the row's end: a row with fewer fields than its header
 * reads the rest as missing. Refused for a column the header doesn't name, or a row the text lacks.
 */
function csvAdded(
	text: string,
	path: Path,
	to: string,
	header?: boolean
): TextEdit {
	// A grid's row has no header to name the cell it leaves out.
	if (readsAsGrid(text)) return { refused: 'place' };
	const { row, names, delimiter, rest } = addedRow(text, path, header) ?? {};
	if (!row || !names || !delimiter || rest?.length !== 1)
		return { refused: 'place' };
	const column = fieldIndex(names, String(rest[0]));
	if (column < 0) return { refused: 'place' };
	const written = row.fields.length;
	if (column < written) return { refused: 'place' };
	return spliced(
		text,
		{ start: row.end, end: row.end },
		delimiter.repeat(column - written + 1) + delimitedField(to, delimiter)
	);
}

/** Writes a field an object of a JSON file lacks (fieldAdded). Refused where what holds it isn't an object written in the text. */
function jsonAdded(
	text: string,
	path: Path,
	to: string,
	format: JsonFormat
): TextEdit {
	const changes = fieldAdded(text, path, to, format);
	return changes ? withChanges(text, changes) : { refused: 'place' };
}

/**
 * Writes a markdown table's cell: over what it holds, a space each side of it where it was empty, or
 * after the row's last cell where the row leaves it out, the cells between written empty.
 */
function markdownCell(text: string, path: Path, to: string): TextEdit {
	const value = markdownWrite(to);
	const r = valueRange(text, path, 'markdown');
	if (r && r.end > r.start) return spliced(text, r, value);
	if (r) {
		// An empty cell: the spaces between its pipes make room for the value.
		let { start, end } = r;
		while (text[start - 1] === ' ') start--;
		while (text[end] === ' ') end++;
		return spliced(text, { start, end }, ` ${value} `);
	}
	const block = markdownLayout(text).blocks[Number(path[1])];
	const row = block?.rows?.[Number(path[3])];
	const column = block?.columns?.indexOf(String(path[4])) ?? -1;
	if (!row || column < 0) return { refused: 'place' };
	const written = tableCells(text, row).length;
	if (column < written) return { refused: 'place' };
	const end = text.slice(row.start, row.end).trimEnd().length + row.start;
	const closed = text[end - 1] === '|' && text[end - 2] !== '\\';
	return spliced(
		text,
		{ start: end, end },
		`${closed ? '' : ' |'}${'  |'.repeat(column - written)} ${value} |`
	);
}

/**
 * Runs an edit on the code of a markdown file's block of data, as on a file of its language, and
 * gives it back as an edit of the whole text. Refused where block `block` holds no such code.
 */
export function inFence(
	text: string,
	block: number,
	edit: (code: string, format: TextFormat) => TextEdit
): TextEdit {
	const fence = fenceCode(text, block);
	if (!fence) return { refused: 'place' };
	const { code, format } = fence;
	const inner = edit(text.slice(code.start, code.end), format);
	if (inner.refused) return inner;
	return {
		text: text.slice(0, code.start) + inner.text + text.slice(code.end),
		range: {
			start: inner.range.start + code.start,
			end: inner.range.end + code.start
		},
		was: inner.was
	};
}

/** Lists the formats whose values are changed in place: JSON, JSON lines, CSV, and markdown's tables and blocks of those. */
const EDITED_FORMATS: ReadonlySet<TextFormat> = new Set([
	'json',
	'ndjson',
	'csv',
	'markdown'
]);

/** Tells whether values of a text read as `format` can be changed in place: where a host offers Edit. */
export const editsInPlace = (format: TextFormat) => EDITED_FORMATS.has(format);

/** Changes the value at `path` in `text`, read as `format`, without proving the result (see editValue). */
function written(
	text: string,
	path: Path,
	to: string,
	format: TextFormat,
	reading: TextReading = {}
): TextEdit {
	if (format === 'markdown') {
		// A block of data: the value inside its code, changed as a file of its language is.
		if (path[0] === 'blocks' && path[2] === 'value')
			return inFence(text, Number(path[1]), (code, inner) =>
				written(code, path.slice(3), to, inner)
			);
		// A table's cell, and nothing else of a markdown file: its text is edited as text.
		if (path[0] !== 'blocks' || path[2] !== 'rows' || path.length !== 5)
			return { refused: 'place' };
		return markdownCell(text, path, to);
	}
	if (!editsInPlace(format)) return { refused: 'format' };
	const r = valueRange(text, path, format, reading);
	// Nothing written there: a field the row or the object leaves out is written anew.
	if (!r)
		return isJson(format)
			? jsonAdded(text, path, to, format)
			: csvAdded(text, path, to, reading.header);
	const [range, by] = isJson(format)
		? jsonWrite(text, r, path, to, format)
		: csvWrite(
				text,
				r,
				to,
				delimitedLayout(text, { rows: 1 }, reading.header).delimiter
			);
	return spliced(text, range, by);
}

/**
 * Tells whether two documents hold the same things in the same places, whatever their values: the
 * same fields in each object, as many items in each list, a markdown file's blocks of the same kinds
 * with their tables and data alike. The value at `at` may be there in one and not in the other: an
 * emptied CSV cell is a field the row no longer has. A list packed into a cell may have other items.
 */
function sameLayout(a: unknown, b: unknown, at: Path | undefined): boolean {
	if (at?.length === 0) return true;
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

/** Tells whether `path` names a cell read as a list of its items (ReadOptions' `lists`). */
const isListCell = (path: Path, format: TextFormat, reading: TextReading) =>
	(format === 'csv' || format === 'markdown')
	&& typeof path.at(-1) === 'string'
	&& Object.hasOwn(reading.lists ?? {}, path.at(-1)!);

/** Says what a value counts as, where text in its place would be a loss. */
function countsAs(v: unknown): MadeText['was'] | undefined {
	if (typeof v === 'number') return 'numbers';
	return typeof v === 'string' && isDateText(v) ? 'dates' : undefined;
}

/**
 * Says what the change from `before` to `after` made text: the number or the date at `path`, one of a column of
 * them, or, as a column's cells are read together, its others.
 */
function madeText(
	before: unknown,
	after: unknown,
	path: Path
): MadeText | undefined {
	const isText = (at: Path) => {
		const v = valueAt(after, at);
		return typeof v === 'string' && v !== '' && countsAs(v) === undefined;
	};
	const held = valueAt(before, path) ?? undefined;
	const own = countsAs(held);
	const table = path.slice(0, -2);
	const rows = valueAt(before, table);
	const column = path.at(-1);
	const listed = Array.isArray(rows) && typeof column === 'string';
	/** Tells whether the column shows as dates: one among notes is a note like the others. */
	const areDates = () => {
		if (!listed) return own === 'dates';
		let dates = 0;
		let others = 0;
		for (const r of rows) {
			const v = valueAt(r, [column]) ?? '';
			if (countsAs(v) === 'dates') dates++;
			else if (v !== '') others++;
		}
		return dates > others;
	};
	if (own && isText(path))
		return own === 'numbers' || areDates() ? { was: own } : undefined;
	if (!listed) return undefined;
	const row = rows.findIndex(
		(r, i) => i !== path.at(-2) && countsAs(valueAt(r, [column]))
	);
	const was = countsAs(valueAt(rows[row], [column]));
	if (!was || (was === 'dates' && !areDates())) return undefined;
	if (isText([...table, row, column])) return { was, others: true };
	return held === undefined && isText(path) ? { was } : undefined;
}

/**
 * Changes the value at `path` in a document's text to `to`, the value as written (`20.03.2024`, not
 * a date): the text with that value's characters replaced, the rest as it was. A value the file
 * leaves out is written anew: a field at the end of a CSV's short row, a key an object lacks, a
 * markdown table's missing cell. `name` is the file's,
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
	name?: string,
	reading: TextReading = {}
): TextEdit {
	if (
		typeof path.at(-1) === 'number'
		&& isListCell(path.slice(0, -1), format, reading)
	)
		return { refused: 'item' };
	const edit = written(text, path, to, format, reading);
	if (edit.refused) return edit;
	let before: unknown;
	let summed: boolean;
	try {
		const read = parseResponse(text, name, reading);
		before = read.value;
		summed = !!read.tables?.some((t) => t.totals);
	} catch {
		return { refused: 'place' };
	}
	// A row, a list or an object is its values: each is changed by itself. A list in one cell is the cell's text.
	const held = valueAt(queried(before), path);
	if (
		typeof held === 'object'
		&& held !== null
		&& !isListCell(path, format, reading)
	)
		return { refused: 'place' };
	if (edit.text === text) return edit;
	let after: unknown;
	try {
		after = parseResponse(edit.text, name, reading).value;
	} catch {
		return { refused: 'broke' };
	}
	if (!sameLayout(before, after, path))
		return { refused: summed ? 'totals' : 'broke' };
	// A field written anew must be where the reader looks for it: of a key an object writes twice, the last counts.
	const added = held === undefined && isJson(format);
	if (added && valueAt(queried(after), path) === undefined)
		return { refused: 'broke' };
	const toText = madeText(queried(before), queried(after), path);
	return toText ? { ...edit, toText } : edit;
}
