// Turns a workbook's sheets into the document it opens as: each sheet a table of records under its name.
import type { CellValue, Sheet } from './workbook';

/** Holds one sheet as a table: its column names, and a record per row with a value under each. */
export interface SheetTable {
	name: string;
	columns: string[];
	records: Record<string, JsonCell>[];
	/** Holds each column's cells' format codes, by row, lined up with `records`. */
	formats: Record<string, (string | null)[]>;
}

export type JsonCell = string | number | boolean;

/**
 * Reads each sheet as a table whose first non-empty row names its columns. Rows with no value are
 * left out, and so are sheets with none. An empty cell is a missing field, as in a CSV: no `null`.
 */
export function sheetTables(sheets: readonly Sheet[]): SheetTable[] {
	return sheets.flatMap((sheet) => {
		const filled = sheet.rows.flatMap((row, i) =>
			row.some((v) => v !== null) ? [i] : []
		);
		if (filled.length === 0) return [];
		const twoRows = groupedHeader(sheet.rows[filled[0]], sheet.rows[filled[1]]);
		const [header, ...body] = twoRows ? filled.slice(1) : filled;
		const columns = columnNames(twoRows ?? sheet.rows[header]);
		const formats: SheetTable['formats'] = Object.fromEntries(
			columns.map((c) => [c, []])
		);
		const records = body.map((i) => {
			const record: Record<string, JsonCell> = {};
			columns.forEach((c, col) => {
				const format = sheet.formats[i]?.[col] ?? null;
				const value = sheet.rows[i][col] ?? null;
				if (value !== null) record[c] = jsonCell(value, format);
				formats[c].push(format);
			});
			return record;
		});
		return [{ name: sheet.name, columns, records, formats }];
	});
}

/**
 * Reads a header two rows deep, as a cross-tab or a pivot table writes it: groups on top, each over
 * its first column and merged across the rest (`2025` over B and C), and every column named below
 * (`Region`, `H1`, `H2`, `H1`, `H2`). Gives each column's heading, the group before its own name
 * (`2025 H1`, `2025 H2`); undefined for anything else. The top row starts empty, so a title above a
 * table (in its first cell) isn't taken for a group, and the row below is all text, so a first row
 * of data isn't either.
 */
export function groupedHeader(
	top: readonly CellValue[] | undefined,
	below: readonly CellValue[] | undefined
): CellValue[] | undefined {
	if (!top || !below || top[0] != null) return undefined;
	const groups = top.flatMap((v, i) => (v === null ? [] : [i]));
	if (groups.length < 2) return undefined;
	const width = Math.max(top.length, below.length);
	const named = (i: number) => below[i] !== null && below[i] !== undefined;
	if (!below.every((v) => v === null || typeof v === 'string'))
		return undefined;
	// Each group spans at least two named columns, as a merged cell over them does.
	const spans = groups.map((g, k) => (groups[k + 1] ?? width) - g);
	if (spans.some((s) => s < 2)) return undefined;
	const out: CellValue[] = [];
	let group: string | undefined;
	for (let i = 0; i < width; i++) {
		if (top[i] != null) group = String(cellText(top[i]!)).trim();
		const own = named(i) ? String(below[i]).trim() : '';
		out.push(group && own ? `${group} ${own}` : own || group || null);
	}
	return out;
}

/** Builds the document a workbook opens as: each sheet's records under its name, in the workbook's order. */
export const workbookDocument = (tables: readonly SheetTable[]) =>
	Object.fromEntries(tables.map((t) => [t.name, t.records]));

/**
 * Names the columns from a header row: a blank heading takes its column's letter (`C`), a repeated one
 * a number after it (`Amount 2`).
 */
export function columnNames(header: readonly CellValue[]): string[] {
	const seen = new Map<string, number>();
	return header.map((cell, i) => {
		const written = cell === null ? '' : String(cellText(cell)).trim();
		const base = written || columnLetter(i);
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		return n === 1 ? base : `${base} ${n}`;
	});
}

/** Gives the letters Excel names a column by, from its index: 0 → A, 26 → AA. */
export function columnLetter(index: number): string {
	let out = '';
	for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
		out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
	return out;
}

/**
 * Writes a cell as JSON: a date as ISO text, cut to what its format shows (a date, a time, or both).
 * Excel's dates carry no time zone, so neither does the text.
 */
export function jsonCell(
	value: Exclude<CellValue, null>,
	format: string | null
): JsonCell {
	if (!(value instanceof Date)) return value;
	const iso = value.toISOString().slice(0, 19);
	const shows = dateParts(format);
	if (shows.date && !shows.time) return iso.slice(0, 10);
	if (shows.time && !shows.date) return iso.slice(11);
	return iso;
}

/** Tells whether a date format code shows the date, the time of day, or both. */
export function dateParts(format: string | null): {
	date: boolean;
	time: boolean;
} {
	if (!format) return { date: true, time: true };
	// Quoted text and bracketed parts (`[$-409]`, `[Red]`) are no date or time.
	const code = format.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
	const time = /[hs]/i.test(code);
	const date =
		/[yd]/i.test(code) || /mmm/i.test(code) || (!time && /m/i.test(code));
	return { date, time };
}

const cellText = (cell: Exclude<CellValue, null>) =>
	cell instanceof Date ? cell.toISOString().slice(0, 10) : cell;
