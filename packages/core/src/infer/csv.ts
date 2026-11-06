import Papa from 'papaparse';
import { localNumbers } from './numerals';

/**
 * CSV and TSV as rows of objects keyed by the header. Every cell arrives as text, so each column
 * converts as a whole and only when all its values agree: numbers that are plainly numbers (not
 * `007`, a ZIP code or a 20-digit ID), `true`/`false`. Dates and JSON in a cell stay text: the
 * renderer reads those already. An empty cell is a missing value: no field, not a written `null`.
 */
export interface Delimited {
	rows: Record<string, unknown>[];
	delimiter: string;
}

/** Spreadsheet exports start with a byte-order mark, which would end up in the first header. */
const withoutBom = (text: string) =>
	text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

export function parseDelimited(text: string): Delimited {
	const result = Papa.parse<string[]>(withoutBom(text), {
		skipEmptyLines: 'greedy'
	});
	const [head = [], ...body] = result.data;
	const delimiter = result.meta.delimiter;
	return { rows: typedRows(head, body, delimiter), delimiter };
}

/**
 * Text cells under a header as rows of objects, each column typed as a whole (see Delimited):
 * a CSV's, a markdown table's. `delimiter` is what separated the cells, never a list separator.
 */
export function typedRows(
	head: string[],
	body: (string | undefined)[][],
	delimiter: string
): Record<string, unknown>[] {
	const names = headerNames(head);
	const columns = names.map((_, i) =>
		convert(
			body.map((r) => r[i]),
			delimiter
		)
	);
	return body.map((_, r) =>
		Object.fromEntries(
			names.flatMap((n, c) =>
				columns[c][r] === undefined ? [] : [[n, columns[c][r]]]
			)
		)
	);
}

/** Header cells as keys: blanks named by position, repeats numbered, as spreadsheets do. */
export function headerNames(head: string[]): string[] {
	const seen = new Map<string, number>();
	return head.map((h, i) => {
		const base = h.trim() || `column ${i + 1}`;
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		return n === 1 ? base : `${base} (${n})`;
	});
}

const INTEGER = /^-?(0|[1-9]\d{0,14})$/;
const DECIMAL = /^-?(0|[1-9]\d{0,14})\.\d+$/;
const COMMA_DECIMAL = /^-?(0|[1-9]\d{0,14}),\d+$/;
const BOOLEAN = /^(true|false)$/i;

function convert(cells: (string | undefined)[], delimiter: string): unknown[] {
	const filled = cells
		.filter((c): c is string => !!c?.trim())
		.map((c) => c.trim());
	const all = (re: RegExp) =>
		filled.length > 0 && filled.every((c) => re.test(c));
	/** Each filled cell, trimmed, as `f` reads it; blanks stay missing. */
	const each = (f: (c: string) => unknown) =>
		cells.map((c) => (c?.trim() ? f(c.trim()) : undefined));
	if (filled.length && filled.every((c) => INTEGER.test(c) || DECIMAL.test(c)))
		return each(Number);
	// A comma decimal only where commas don't separate the fields.
	if (delimiter !== ',' && all(COMMA_DECIMAL))
		return each((c) => Number(c.replace(',', '.')));
	const local = localNumbers(filled, { commaDecimal: delimiter !== ',' });
	if (local) {
		let i = 0;
		return each(() => local[i++]);
	}
	if (all(BOOLEAN)) return each((c) => c.toLowerCase() === 'true');
	const sep = listSeparator(filled, delimiter);
	if (sep)
		return each((c) =>
			c
				.split(sep)
				.map((s) => s.trim())
				.filter(Boolean)
		);
	return cells.map((c) => (c?.trim() ? c : undefined));
}

/** Longer than this, a piece reads as prose a semicolon happens to split, not a list item. */
const ITEM_MAX = 30;

/**
 * The separator a column packs lists with (`gift;priority`, `a | b`), when every cell splits
 * on it into short items and some hold more than one. Never the field delimiter.
 */
function listSeparator(
	filled: string[],
	delimiter: string
): string | undefined {
	return [';', '|'].find((sep) => {
		if (sep === delimiter || filled.length < 2) return false;
		const several = filled.filter((c) => c.includes(sep)).length;
		return (
			several * 5 >= filled.length
			&& filled.every((c) =>
				c.split(sep).every((s) => s.trim() && s.trim().length <= ITEM_MAX)
			)
		);
	});
}

export const isDelimitedName = (name: string) => /\.(csv|tsv)$/i.test(name);

/** Where each data row sits in the text, header left out; a quoted line break stays in its row. */
export const rowRanges = (text: string) => delimitedLayout(text).rows;

/** Where each row sits in the text, and what the header calls its fields, as parseDelimited does. */
export function delimitedLayout(text: string): {
	rows: { start: number; end: number }[];
	names: string[];
	delimiter: string;
} {
	const bom = text.length - withoutBom(text).length;
	const ends: number[] = [];
	let head: string[] = [];
	let delimiter = ',';
	Papa.parse<string[]>(withoutBom(text), {
		skipEmptyLines: 'greedy',
		step: (r) => {
			if (!ends.length) {
				head = r.data;
				delimiter = r.meta.delimiter;
			}
			ends.push(r.meta.cursor + bom);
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

/** Where a row's fields sit, quotes included: a delimiter or line break inside quotes is the field's. */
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
 * Whether pasted text reads as CSV or TSV: a header and rows with the same number of fields, at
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
 * The first rows, whole: a sample can end inside a row (a long quoted JSON column), so that row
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
