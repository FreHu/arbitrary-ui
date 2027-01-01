// Turns a workbook's sheets into the document it opens as: each sheet a table of records under its name.
import {
	columnLetter,
	GRID_ROW
} from '@arbitrary-ui/core/infer/column-letters';
import { Formula } from './formula-text';
import type { CellValue, Sheet } from './workbook';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/** Holds one sheet as a table: its column names, and a record per row with a value under each. */
export interface SheetTable {
	name: string;
	columns: string[];
	records: Record<string, JsonCell>[];
	/** Holds each column's cells' format codes, by row, lined up with `records`. */
	formats: Record<string, (string | null)[]>;
	/** Holds the formulas without a saved result, by record and column. */
	formulas?: (Record<string, Formula> | undefined)[];
	/** Lists the records and columns the sender hid in Excel. */
	hiddenRecords?: ReadonlySet<number>;
	hiddenColumns?: ReadonlySet<string>;
	/** Says the sender hid the sheet. */
	hidden?: true;
	/**
	 * Marks a sheet that isn't one table, shown as its grid: a record per row, its cells under their
	 * column letters, beside the row's number as Excel shows it.
	 */
	grid?: true;
}

/** Holds a cell's value in the document; `null` for a formula without a saved result. */
export type JsonCell = string | number | boolean | null;

/**
 * Reads each sheet that is a CSV in a sheet (isTable) as a table whose first row names its columns;
 * any other sheet as its grid (sheetGrid). Sheets with no value are left out. An empty cell is a
 * missing field, as in a CSV: `null` is a formula without a saved result.
 */
export function sheetTables(sheets: readonly Sheet[]): SheetTable[] {
	return sheets.flatMap((sheet) => {
		const filled = sheet.rows.flatMap((row, i) =>
			row.some((v) => v !== null) ? [i] : []
		);
		if (filled.length === 0) return [];
		if (!isTable(sheet.rows)) return [sheetGrid(sheet)];
		const [header, ...body] = filled;
		const columns = columnNames(sheet.rows[header]);
		const formats: SheetTable['formats'] = Object.fromEntries(
			columns.map((c) => [c, []])
		);
		const formulas: NonNullable<SheetTable['formulas']> = [];
		const records = body.map((i, at) => {
			const record: Record<string, JsonCell> = {};
			columns.forEach((c, col) => {
				const format = sheet.formats[i]?.[col] ?? null;
				const value = sheet.rows[i][col] ?? null;
				if (value !== null) setOwn(record, c, jsonCell(value, format));
				if (value instanceof Formula) setOwn((formulas[at] ??= {}), c, value);
				formats[c].push(format);
			});
			return record;
		});
		return [
			{
				name: sheet.name,
				columns,
				records,
				formats,
				...(formulas.length && { formulas }),
				...hiddenOf(sheet, columns, body)
			}
		];
	});
}

/** Gives what the sender hid of a sheet as its table has it: `rows` holds each record's row, `columns` each column's name. */
function hiddenOf(
	{ hiddenRows, hiddenColumns, hidden }: Sheet,
	columns: readonly string[],
	rows: readonly number[]
): Pick<SheetTable, 'hiddenRecords' | 'hiddenColumns' | 'hidden'> {
	return {
		...(hiddenRows && {
			hiddenRecords: new Set(
				rows.flatMap((row, i) => (hiddenRows.has(row) ? [i] : []))
			)
		}),
		...(hiddenColumns && {
			hiddenColumns: new Set(columns.filter((_, c) => hiddenColumns.has(c)))
		}),
		...(hidden && { hidden })
	};
}

/**
 * Tells whether a sheet is a CSV in a sheet, by where its cells are, nothing else: its header is its
 * first row with a value, from column A, with no empty heading between its first and its last; no row is wider than
 * the header; and no empty row comes between the header and the last row. A title above a table, tables side by side
 * or stacked, a form and a report with a footnote after a gap each break one of those. A sheet that
 * passes may still hold a pivot table pasted as values or a totals row: nothing in it states
 * otherwise, and nothing is guessed.
 */
export function isTable(rows: readonly (readonly CellValue[])[]): boolean {
	const first = rows.findIndex((row) => lastFilled(row) >= 0);
	const header = rows[first];
	if (!header || header[0] === null || header[0] === undefined) return false;
	const width = lastFilled(header) + 1;
	if (header.slice(0, width).some((v) => v === null)) return false;
	const last = rows.findLastIndex((row) => lastFilled(row) >= 0);
	for (let i = first + 1; i <= last; i++) {
		const end = lastFilled(rows[i]);
		if (end < 0 || end >= width) return false;
	}
	return true;
}

/** Finds the column of a row's last cell with a value, or -1 for an empty row. */
const lastFilled = (row: readonly CellValue[] | undefined) =>
	row ? row.findLastIndex((v) => v !== null && v !== undefined) : -1;

/**
 * Shows a sheet that isn't one table as its grid, as Excel lays it out: a record per row up to its
 * last with a value, empty rows included so the numbers stay Excel's, its cells under their column
 * letters. Each cell keeps its own format: a grid's column mixes a form's labels, dates and amounts.
 */
function sheetGrid(sheet: Sheet): SheetTable {
	const last = sheet.rows.findLastIndex((row) => lastFilled(row) >= 0);
	const rows = sheet.rows.slice(0, last + 1);
	const width = rows.reduce((n, row) => Math.max(n, lastFilled(row)), -1) + 1;
	const letters = Array.from({ length: width }, (_, i) => columnLetter(i));
	const columns = [ROW, ...letters];
	const formats: SheetTable['formats'] = Object.fromEntries(
		letters.map((l) => [l, []])
	);
	const formulas: NonNullable<SheetTable['formulas']> = [];
	const records = rows.map((row, i) => {
		const record: Record<string, JsonCell> = { [ROW]: i + 1 };
		letters.forEach((letter, col) => {
			const value = row[col] ?? null;
			const format = sheet.formats[i]?.[col] ?? null;
			if (value !== null) record[letter] = jsonCell(value, format);
			if (value instanceof Formula) (formulas[i] ??= {})[letter] = value;
			formats[letter].push(format);
		});
		return record;
	});
	return {
		name: sheet.name,
		columns,
		records,
		formats,
		...(formulas.length && { formulas }),
		grid: true,
		...hiddenOf(
			sheet,
			letters,
			rows.map((_, i) => i)
		)
	};
}

/** Names the column of a grid's row numbers, as Excel numbers its rows: as a CSV's grid does. */
const ROW = GRID_ROW;

/** Builds the document a workbook opens as: each sheet's records under its name, in the workbook's order. */
export const workbookDocument = (tables: readonly SheetTable[]) =>
	Object.fromEntries(tables.map((t) => [t.name, t.records]));

/**
 * Names the columns from a header row: a blank heading takes its column's letter (`C`), a repeated one
 * the first number after it that no heading has (`Amount 2`).
 */
export function columnNames(header: readonly CellValue[]): string[] {
	const written = header.map((cell) =>
		cell === null ? '' : String(cellText(cell)).trim()
	);
	const taken = new Set(written);
	const used = new Set<string>();
	return written.map((heading, i) => {
		const base = heading || columnLetter(i);
		let name = base;
		if (used.has(base) || (!heading && taken.has(base)))
			for (let n = 2; used.has(name) || taken.has(name); n++)
				name = `${base} ${n}`;
		used.add(name);
		return name;
	});
}

export { columnLetter };

/**
 * Writes a cell as JSON: a date as ISO text, cut to what its format shows (a date, a time, or both).
 * Excel's dates carry no time zone, so neither does the text.
 */
export function jsonCell(
	value: Exclude<CellValue, null>,
	format: string | null
): JsonCell {
	if (value instanceof Formula) return null;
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

const cellText = (cell: Exclude<CellValue, null>) => {
	if (cell instanceof Formula) return cell.text;
	return cell instanceof Date ? cell.toISOString().slice(0, 10) : cell;
};
