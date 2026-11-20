// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- the declaration is no module to import: this brings it into every program that reads csv.ts
/// <reference path="./papaparse.d.ts" />
import Papa from 'papaparse';
import { BOOLEAN, NUMBER } from './guards';
import { EACH, pathPattern, type Hint, type Hints, type Path } from './hints';
import { humanizeKey, keyWords } from './keys';
import { numericDates } from './numeric-dates';
import { localNumbers } from './numerals';
import { recordOf } from './record';

/**
 * Holds CSV and TSV as rows of objects keyed by the header. Every cell arrives as text, so each column
 * converts as a whole and only when all its values agree: numbers that are plainly numbers (not
 * `007`, a ZIP code, a 20-digit ID, versions or codes like `7412.20`), `true`/`false`, dates
 * written as digits (`15.03.2024`) as ISO ones. ISO dates and JSON in a cell stay text: the
 * renderer reads those already. An empty cell is a missing value: no field, not a written `null`.
 */
export interface Delimited extends TypedRows {
	delimiter: string;
}

/** Spreadsheet exports start with a byte-order mark, which would end up in the first header. */
const withoutBom = (text: string) =>
	text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

/** Sets how far Papa looks to guess line endings, and so how far delimiterOf reads. */
const GUESS_SPAN = 1024 * 1024;

/**
 * Returns the delimiter Papa would guess, from the first megabyte. Papa guesses from the first ten rows,
 * but to find them splits the whole text, once per candidate (six), when it holds no quotes: at
 * a million rows, 0.4 s of a 1 s parse. Undefined when the first ten rows run past it: Papa then
 * guesses as it does.
 */
function delimiterOf(text: string): string | undefined {
	const head = text.slice(0, GUESS_SPAN);
	const r = Papa.parse<string[]>(head, {
		skipEmptyLines: 'greedy',
		preview: 11
	});
	return head.length === text.length || r.data.length > 10
		? r.meta.delimiter
		: undefined;
}

/** Tells whether a row is one Papa's `skipEmptyLines: 'greedy'` drops; it joins every row to ask. */
const isBlankRow = (row: string[]) => row.every((c) => !c.trim());

/**
 * Reads the last cell of a file cut off inside a quoted field as the text it holds: Papa drops the
 * opening quote of a field never closed but leaves its quotes doubled (`{""at"":""…`). A quoted
 * field runs to the file's end once it isn't closed, so it is always the last row's last cell.
 */
function unquoteCutField(rows: string[][]) {
	const last = rows.at(-1);
	if (last?.length)
		last[last.length - 1] = last[last.length - 1].replaceAll('""', '"');
}

/** Returns the cells as written, the header apart and blank rows left out: one row each of `rows`. */
export function delimitedCells(text: string): {
	head: string[];
	body: string[][];
	delimiter: string;
} {
	const input = withoutBom(text);
	const result = Papa.parse<string[]>(input, {
		delimiter: delimiterOf(input)
	});
	if (result.errors.some((e) => e.code === 'MissingQuotes'))
		unquoteCutField(result.data);
	// Copied only to drop blank rows; most files have none, and the header comes off in place.
	const body = result.data.some(isBlankRow)
		? result.data.filter((r) => !isBlankRow(r))
		: result.data;
	const head = body.shift() ?? [];
	return {
		head,
		body,
		delimiter: result.meta.delimiter
	};
}

export function parseDelimited(text: string): Delimited {
	const { head, body, delimiter } = delimitedCells(text);
	// A separator the whole text lacks no column packs lists with: one search, not one a cell.
	const separators = LIST_SEPARATORS.filter((s) => text.includes(s));
	return { ...typedRows(head, body, delimiter, separators), delimiter };
}

/** Lists what a column may pack lists with (`gift;priority`, `a | b`). */
const LIST_SEPARATORS = [';', '|'];

export interface TypedRows {
	rows: Record<string, unknown>[];
	/** Holds the columns' names, as the rows key them (headerNames). */
	names: string[];
	/**
	 * Holds the columns of numbers all written with the same digits after the decimal point, by name:
	 * `1004.40` and `148.00` are 2. What parsing them as numbers loses.
	 */
	decimals: Record<string, number>;
}

/**
 * Turns text cells under a header into rows of objects, each column typed as a whole (see Delimited):
 * a CSV's, a markdown table's. `delimiter` is what separated the cells, never a list separator;
 * `separators`, the list separators a column may use.
 */
export function typedRows(
	head: string[],
	body: (string | undefined)[][],
	delimiter: string,
	separators: readonly string[] = LIST_SEPARATORS
): TypedRows {
	const names = headerNames(head);
	const cells = trimmedColumns(body, names.length);
	const lists = separators.filter((s) => s !== delimiter);
	const decimals: Record<string, number> = {};
	const columns = cells.map((c, i) => {
		const typed = convert(
			c,
			body,
			i,
			delimiter,
			lists,
			namesWrittenAsIs(names[i])
		);
		const d = writtenDecimals(c.filled, typed);
		if (d !== undefined) decimals[names[i]] = d;
		return typed;
	});
	return {
		rows: body.map((_, r) => recordOf(names, (c) => columns[c][r])),
		names,
		decimals
	};
}

/**
 * Finds the digits after the decimal point every cell of a column read as numbers is written with, when
 * they all have the same and some: `1004.40`, `148.00` are 2; `12.5` beside `3.25`, or whole
 * numbers, none. Counted as the digits a cell has past its number's whole part, which holds for
 * every convention localNumbers reads (`1 004,40`, `1,004.40`) and isn't fooled by a group's.
 */
function writtenDecimals(
	filled: string[],
	typed: unknown[]
): number | undefined {
	let d: number | undefined;
	let i = 0;
	for (const v of typed) {
		if (v === undefined) continue;
		if (typeof v !== 'number') return undefined;
		const n = digitCount(filled[i++]) - String(Math.trunc(Math.abs(v))).length;
		if (n < 1 || (d !== undefined && n !== d)) return undefined;
		d = n;
	}
	return d;
}

const DIGIT = /\p{Nd}/u;

/** Counts the digits in `s`, of any numbering system. */
function digitCount(s: string): number {
	let n = 0;
	for (const c of s) {
		const code = c.charCodeAt(0);
		if (code >= 48 && code <= 57) n++;
		else if (code > 127 && DIGIT.test(c)) n++;
	}
	return n;
}

/**
 * Decides whether a header is written for readers, not a field name: it has a space or something keys don't hold
 * (`Value (CZK)`, `Unit price`, `% change`), so it shows as written. `unit_price`, `UnitPrice`
 * and `Date` are names, read as keys are.
 */
export const readsAsProse = (header: string) => /[^\w.:@#$-]/.test(header);

/**
 * Builds the hints a table's own text states, for its rows at `rows`: each heading in `asWritten` as its label,
 * each column's written decimals as its `sourceDecimals`.
 */
export function tableHints(
	rows: Path,
	{ names, decimals }: Pick<TypedRows, 'names' | 'decimals'>,
	asWritten: (name: string) => boolean
): Hints {
	const out: Hints = {};
	for (const [i, name] of names.entries()) {
		const hint: Hint = {};
		if (name !== unnamed(i) && asWritten(name) && humanizeKey(name) !== name)
			hint.label = name;
		if (decimals[name] !== undefined) hint.sourceDecimals = decimals[name];
		if (hint.label !== undefined || hint.sourceDecimals !== undefined)
			out[pathPattern([...rows, EACH, name])] = hint;
	}
	return out;
}

/** Holds a column's cells trimmed, a blank as undefined (a missing value); the filled ones apart. */
interface Cells {
	trimmed: unknown[];
	filled: string[];
	/** Marks that some cell had spaces around it, which text keeps. */
	padded: boolean;
}

/** Reads the cells of `width` columns, each read once, row by row: column by column read every row ten times. */
function trimmedColumns(
	body: (string | undefined)[][],
	width: number
): Cells[] {
	const columns: Cells[] = Array.from({ length: width }, () => ({
		trimmed: new Array<unknown>(body.length),
		filled: [],
		padded: false
	}));
	for (let r = 0; r < body.length; r++) {
		const row = body[r];
		for (let i = 0; i < width; i++) {
			const c = row[i];
			const t = c?.trim() || undefined;
			const col = columns[i];
			col.trimmed[r] = t;
			if (t === undefined) continue;
			col.filled.push(t);
			if (t !== c) col.padded = true;
		}
	}
	return columns;
}

/** Gives a blank header its name: no one wrote it. */
const unnamed = (i: number) => `column ${i + 1}`;

/** Turns header cells into keys: blanks named by position, repeats numbered, as spreadsheets do. */
export function headerNames(head: string[]): string[] {
	const seen = new Map<string, number>();
	return head.map((h, i) => {
		const base = h.trim() || unnamed(i);
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		return n === 1 ? base : `${base} (${n})`;
	});
}

/** Lists the last words of a header whose digits name something rather than count it. */
const WRITTEN_AS_IS = new Set(['version', 'ver', 'revision', 'rev', 'code']);

/**
 * Decides whether a header is like `version`, `api_ver`, `Rev.`, `Customs code`, `zipCode`: its `1.10` is not `1.1`
 * and its `7412.20` not `7412.2`, so no number is read in it.
 */
export function namesWrittenAsIs(header: string): boolean {
	return WRITTEN_AS_IS.has(keyWords(header).at(-1) ?? '');
}

/**
 * Decides whether the cells are numbers with a trailing zero after two or more decimals, and not all with the same count of
 * decimals: `1.10`, `2.0`, `3.00` are versions, whatever the header says. A writer that pads
 * prices pads them all alike (`12.50`, `3.00`).
 */
function versionsByValue(filled: string[]): boolean {
	let decimals: number | undefined;
	let varies = false;
	let trailingZero = false;
	for (const c of filled) {
		// `1,234.50` beside `12,345,678` is a spreadsheet's amounts, not versions.
		if (!NUMBER.test(c)) return false;
		const point = c.indexOf('.');
		const n = point < 0 ? 0 : c.length - point - 1;
		// Not `12.0`: Python and pandas write every whole float that way, beside `13.5`.
		if (n > 1 && c.endsWith('0')) trailingZero = true;
		if (decimals === undefined) decimals = n;
		else if (n !== decimals) varies = true;
		if (trailingZero && varies) return true;
	}
	return false;
}

const COMMA_DECIMAL = /^-?(0|[1-9]\d{0,14}),\d+$/;

/** Types column `i` of `body` as a whole (see Delimited); overwrites `cells.trimmed`. */
function convert(
	{ trimmed, filled, padded }: Cells,
	body: (string | undefined)[][],
	i: number,
	delimiter: string,
	separators: readonly string[],
	asWritten: boolean
): unknown[] {
	/** Reads each filled cell, trimmed, with `f`, in place; blanks stay missing. */
	const each = (f: (c: string, r: number) => unknown) => {
		for (let r = 0; r < trimmed.length; r++)
			if (trimmed[r] !== undefined) trimmed[r] = f(trimmed[r] as string, r);
		return trimmed;
	};
	if (!asWritten && !versionsByValue(filled)) {
		const numbers = readAll(trimmed, (c) => (NUMBER.test(c) ? Number(c) : NO));
		if (numbers) return numbers;
		// A comma decimal only where commas don't separate the fields.
		const commaDecimals =
			delimiter !== ','
			&& readAll(trimmed, (c) =>
				COMMA_DECIMAL.test(c) ? Number(c.replace(',', '.')) : NO
			);
		if (commaDecimals) return commaDecimals;
		const local = localNumbers(filled, { commaDecimal: delimiter !== ',' });
		if (local) {
			let i = 0;
			return each(() => local[i++]);
		}
	}
	if (!asWritten) {
		const dates = numericDates(filled);
		if (dates) {
			let i = 0;
			return each(() => dates[i++]);
		}
	}
	const booleans = readAll(trimmed, (c) =>
		BOOLEAN.test(c) ? c.toLowerCase() === 'true' : NO
	);
	if (booleans) return booleans;
	const sep = listSeparator(filled, separators);
	if (sep)
		return each((c) =>
			c
				.split(sep)
				.map((s) => s.trim())
				.filter(Boolean)
		);
	// Text as written, its spaces kept: read again only where some cell had them.
	return padded ? each((_, r) => body[r][i]) : trimmed;
}

/** Marks what a reader in readAll returns for a cell it doesn't read. */
const NO = Symbol('no');

/**
 * Reads every filled cell with `read`, in one pass (a second pass over the same strings cost as
 * much as the first); returns undefined at the first it doesn't read, or when no cell is filled.
 */
function readAll(
	trimmed: unknown[],
	read: (c: string) => unknown
): unknown[] | undefined {
	const out: unknown[] = new Array(trimmed.length);
	let any = false;
	for (let r = 0; r < trimmed.length; r++) {
		const c = trimmed[r];
		if (c === undefined) continue;
		const v = read(c as string);
		if (v === NO) return undefined;
		out[r] = v;
		any = true;
	}
	return any ? out : undefined;
}

/** Limits a list item's length: longer than this, a piece reads as prose a semicolon happens to split, not a list item. */
const ITEM_MAX = 30;
/** Matches any of LIST_SEPARATORS. */
const ANY_SEPARATOR = /[;|]/;

/**
 * Finds the one of `separators` a column packs lists with, when every cell splits on it into short
 * items and some hold more than one.
 */
function listSeparator(
	filled: string[],
	separators: readonly string[]
): string | undefined {
	if (filled.length < 2 || !separators.length) return undefined;
	// How many cells hold each, in one pass that stops once none can reach a fifth: most
	// columns hold none, which one search per cell says.
	const needed = filled.length / 5;
	const several = separators.map(() => 0);
	let most = 0;
	for (let k = 0; k < filled.length; k++) {
		if (most + filled.length - k < needed) break;
		const c = filled[k];
		if (!ANY_SEPARATOR.test(c)) continue;
		for (let j = 0; j < separators.length; j++)
			if (c.includes(separators[j])) most = Math.max(most, ++several[j]);
	}
	return separators.find(
		(sep, j) =>
			several[j] * 5 >= filled.length
			&& filled.every((c) =>
				c.split(sep).every((s) => s.trim() && s.trim().length <= ITEM_MAX)
			)
	);
}

export const isDelimitedName = (name: string) => /\.(csv|tsv)$/i.test(name);

/** Finds where each data row sits in the text, header left out; a quoted line break stays in its row. */
export const rowRanges = (text: string) => delimitedLayout(text).rows;

/**
 * Finds where each row sits in the text, and what the header calls its fields, as parseDelimited does.
 * `until`: read only as far as needed, through the row that reaches `offset` or the first `rows`
 * data rows; a cursor near the start of a 90 MB file needs its first rows, not all of them.
 */
export function delimitedLayout(
	text: string,
	until: { offset?: number; rows?: number } = {}
): {
	rows: { start: number; end: number }[];
	names: string[];
	delimiter: string;
} {
	const bom = text.length - withoutBom(text).length;
	const ends: number[] = [];
	let head: string[] = [];
	let delimiter = ',';
	const input = withoutBom(text);
	Papa.parse<string[]>(input, {
		skipEmptyLines: 'greedy',
		delimiter: delimiterOf(input),
		step: (r, parser) => {
			if (!ends.length) {
				head = r.data;
				delimiter = r.meta.delimiter;
			}
			const end = r.meta.cursor + bom;
			ends.push(end);
			// Past its line break by at most two characters: the row reaches `offset`. A data row
			// at least, which an offset in the header names.
			if (
				ends.length > 1
				&& ((until.offset !== undefined && end >= until.offset + 2)
					|| (until.rows !== undefined && ends.length > until.rows))
			)
				parser.abort();
		}
	});
	// The cursor stops past the line break that ends a row: its row goes up to the break.
	const trimmed = (end: number) =>
		end
		- (/\r?\n$/.exec(text.slice(Math.max(0, end - 2), end))?.[0].length ?? 0);
	return {
		rows: ends
			.slice(1)
			.map((end, i) => ({ start: ends[i], end: trimmed(end) })),
		names: headerNames(head),
		delimiter
	};
}

/** Finds where a row's fields sit, quotes included: a delimiter or line break inside quotes is the field's. */
export function fieldRanges(
	text: string,
	row: { start: number; end: number },
	delimiter: string
): { start: number; end: number }[] {
	const fields = [];
	let start = row.start;
	let quoted = false;
	for (let i = row.start; i < row.end; i++) {
		if (text[i] === '"') quoted = !quoted;
		else if (!quoted && text.startsWith(delimiter, i)) {
			fields.push({ start, end: i });
			start = i + delimiter.length;
			i = start - 1;
		}
	}
	fields.push({ start, end: row.end });
	return fields;
}

/**
 * Decides whether pasted text reads as CSV or TSV: a header and rows with the same number of fields, at
 * least two, and not lines of `key: value` (YAML, which some CSV-like text also passes for).
 */
export function looksDelimited(text: string): boolean {
	const sample = withoutBom(text).slice(0, 64_000);
	const lines = sample.split(/\r?\n/).filter((l) => l.trim());
	if (lines.length < 2) return false;
	if (lines.filter((l) => /^\s*[\w"'-]+:\s/.test(l)).length * 2 >= lines.length)
		return false;
	const rows = sampleRows(withoutBom(text));
	const widths = new Set(rows.map((row) => row.length));
	return widths.size === 1 && rows[0].length >= 2 && rows.length >= 2;
}

/**
 * Reads the first rows, whole: a sample can end inside a row (a long quoted JSON column), so that row
 * is dropped, and a sample with fewer than two whole rows grows. Parsing the whole text instead
 * cost ~100x on the 100k-row example, preview or not.
 */
function sampleRows(text: string, size = 64_000): string[][] {
	const r = Papa.parse<string[]>(text.slice(0, size), {
		skipEmptyLines: 'greedy',
		preview: 50
	});
	// Stopped by the preview, every row is whole; else the last ran into the sample's end.
	const cut = size < text.length && !r.meta.truncated;
	const rows = cut ? r.data.slice(0, -1) : r.data;
	return rows.length < 2 && cut ? sampleRows(text, size * 8) : rows;
}
