// Reads an .xlsx workbook into its sheets' rows, with each cell's number format.
//
// `read-excel-file`'s `detailed` output gives each cell's format: the code of a custom one, the ID of
// a built-in one, which `BUILT_IN_FORMATS` turns into its code. An ID below 100 the file defines itself comes as an ID
// too, and its code from the file (parts.ts).
//
// The `universal` entry parses on the page's own thread; fflate unzips a workbook over 512 KB in
// `blob:` workers, which each host's policy allows. The `browser` entry starts a worker of its own
// from a `blob:` URL.
import { DAY_MS, HOUR_MS } from '@arbitrary-ui/core/infer/values/time-units';
import type { LeftOutSheet, NotShown } from '@arbitrary-ui/core/plugins';
import {
	listSheets,
	rawCells,
	readSheetParts,
	type ListedSheet,
	type RawCell,
	type SheetParts,
	type WorkbookParts
} from './parts';
import { isDateFormat } from './format-options';
import { Formula } from './formula-text';

// Loaded when a workbook is read: a page that shows no workbook loads none of the reader.
const readXlsxFile = async () =>
	(await import('read-excel-file/universal')).default;

/** Holds a cell's value as stored in the workbook: dates as `Date`, formulas as their saved result, or as `Formula` without one. */
export type CellValue = string | number | boolean | Date | Formula | null;

/** Holds one sheet: its name, its rows, and each cell's number format code lined up with them. */
export interface Sheet {
	name: string;
	rows: CellValue[][];
	/** Holds each cell's format code (`#,##0.00`, `dd.mm.yyyy`, `@`), or `null` where it has none. */
	formats: (string | null)[][];
	/** Lists the rows and columns the sender hid, from 0. */
	hiddenRows?: ReadonlySet<number>;
	hiddenColumns?: ReadonlySet<number>;
	/** Says the sender hid the whole sheet. */
	hidden?: true;
}

/**
 * Holds the codes of the locale-independent built-in number formats, by ID. A file names these by
 * `numFmtId` alone, without writing the code. ECMA-376 Part 1, §18.8.30 (numFmt). ID `0`
 * ("General") is no format, so it's absent.
 */
const BUILT_IN_FORMATS: Readonly<Record<number, string>> = {
	1: '0',
	2: '0.00',
	3: '#,##0',
	4: '#,##0.00',
	9: '0%',
	10: '0.00%',
	11: '0.00E+00',
	12: '# ?/?',
	13: '# ??/??',
	14: 'mm-dd-yy',
	15: 'd-mmm-yy',
	16: 'd-mmm',
	17: 'mmm-yy',
	18: 'h:mm AM/PM',
	19: 'h:mm:ss AM/PM',
	20: 'h:mm',
	21: 'h:mm:ss',
	22: 'm/d/yy h:mm',
	37: '#,##0 ;(#,##0)',
	38: '#,##0 ;[Red](#,##0)',
	39: '#,##0.00;(#,##0.00)',
	40: '#,##0.00;[Red](#,##0.00)',
	45: 'mm:ss',
	46: '[h]:mm:ss',
	47: 'mmss.0',
	48: '##0.0E+0',
	49: '@'
};

/** Finds a cell's format code, one the file defines (`own`) before a built-in one, or returns `null` when it has none or uses General. */
function formatCode(
	{ format, formatId }: { format?: string; formatId?: number },
	own: WorkbookParts['formats']
): string | null {
	const code =
		format
		?? (formatId === undefined
			? undefined
			: (own.get(formatId) ?? BUILT_IN_FORMATS[formatId]));
	return !code || /^general$/i.test(code) ? null : code;
}

/** Turns a count of days into the date it is for Excel, whose 1900 has a February 29, as the reader does. */
function dateOf(days: number, from1904: boolean): Date {
	const n = days + (from1904 ? 1462 : 0);
	return new Date(Math.round((n - (n < 60 ? 25_568 : 25_569)) * DAY_MS));
}

/** Counts from where the reader gives a format's code; below, it gives the number alone. */
const READER_KNOWS = 100;

/** Matches a format that counts a length of time past a day, an hour or a minute: `[h]:mm`. */
const ELAPSED = /\[(?:h+|m+|s+)\]/i;

/** Tells whether a format shows a length of time: 37:30 hours, no time of day. */
export const isElapsed = (code: string | null) =>
	code !== null && ELAPSED.test(code.replace(/"[^"]*"|\\./g, ''));

/** Bounds the dates Excel shows, from 1900 (or a time alone, on its day 0) to 9999: beyond, it fills the cell with `#`. */
const FIRST_DATE = Date.UTC(1899, 11, 30);
const LAST_DATE = Date.UTC(10000, 0, 1);

/** Writes a number of days as a length of time in ISO 8601: 1.5625 is `PT37H30M`. */
export function isoLength(days: number): string {
	const ms = Math.round(Math.abs(days) * DAY_MS);
	const [h, m, s] = [
		Math.floor(ms / HOUR_MS),
		Math.floor(ms / 60_000) % 60,
		(ms % 60_000) / 1000
	];
	const parts = [h && `${h}H`, m && `${m}M`, s && `${s}S`].filter(Boolean);
	return `${days < 0 && ms ? '-' : ''}PT${parts.join('') || '0S'}`;
}

/** Pads a row to hold `column`. */
function reach<T>(row: (T | null)[], column: number) {
	while (row.length <= column) row.push(null);
}

/**
 * Puts right what the reader's values lose: an error and a formula without a result, which it reads as empty; a
 * length of time, which it reads as a date; and a number no date can be, whose date is none. Each is taken from the sheet's own XML, and so are
 * `numbers`, the cells it took for dates by their formats' numbers alone.
 */
function withRaw(
	sheet: Sheet,
	{ xml, errors, formulas }: SheetParts,
	numbers: ReadonlySet<string>
) {
	const { rows, formats } = sheet;
	const place = ({ row, column }: RawCell, value: string | Formula) => {
		while (rows.length <= row) {
			rows.push([]);
			formats.push([]);
		}
		reach(rows[row], column);
		reach(formats[row], column);
		rows[row][column] = value;
	};
	for (const cell of errors) {
		place(cell, cell.value);
		formats[cell.row][cell.column] = null;
	}
	for (const cell of formulas)
		place(cell, new Formula(cell.value, cell.row, cell.column));
	/** Lists the cells whose number is needed as stored, by row and column. */
	const wanted = new Map<string, 'length' | 'number' | 'none'>();
	rows.forEach((cells, r) =>
		cells.forEach((v, c) => {
			if (!(v instanceof Date)) return;
			const ms = v.getTime();
			const at = `${r},${c}`;
			if (numbers.has(at)) wanted.set(at, 'number');
			else if (isElapsed(formats[r][c])) wanted.set(at, 'length');
			else if (!(ms >= FIRST_DATE && ms < LAST_DATE)) wanted.set(at, 'none');
		})
	);
	if (!wanted.size) return;
	for (const { row, column, value } of rawCells(xml, (_, r, c) =>
		wanted.has(`${r},${c}`)
	)) {
		const n = Number(value);
		const kind = wanted.get(`${row},${column}`);
		rows[row][column] = kind === 'length' ? isoLength(n) : n;
		// A date's format says nothing of a number no date can be.
		if (kind === 'none') formats[row][column] = null;
		wanted.delete(`${row},${column}`);
	}
	// Not in the XML as a number: nothing to show, rather than a date it isn't.
	for (const key of wanted.keys()) {
		const [r, c] = key.split(',').map(Number);
		rows[r][c] = null;
	}
}

const hasCells = ({ rows }: Sheet) =>
	rows.some((row) => row.some((v) => v !== null));

/** Says what lies on a sheet without a cell, the most telling first; undefined for an empty one. */
function onlyHolds({ on }: SheetParts): LeftOutSheet['kind'] | undefined {
	if (on.charts) return 'charts';
	if (on.pivots) return 'pivot';
	if (on.textBoxes) return 'text';
	return on.pictures.length ? 'pictures' : undefined;
}

/** Says what of the workbook isn't shown and what its sender hid; undefined where all of it shows and nothing was. */
function notShown(
	listed: readonly ListedSheet[],
	read: readonly { sheet: Sheet; parts: SheetParts }[]
): NotShown | undefined {
	const kinds = new Map<string, LeftOutSheet['kind']>();
	for (const { name, noTable } of listed) if (noTable) kinds.set(name, noTable);
	const hidden = { sheets: 0, columns: 0, rows: 0 };
	const on = { charts: 0, textBoxes: 0, comments: 0 };
	const pictures = new Set<string>();
	let formulas = 0;
	for (const { sheet, parts } of read) {
		if (!hasCells(sheet)) {
			const kind = onlyHolds(parts);
			if (kind) kinds.set(sheet.name, kind);
			continue;
		}
		formulas += parts.formulas.length;
		on.charts += parts.on.charts;
		on.textBoxes += parts.on.textBoxes;
		on.comments += parts.on.comments;
		for (const p of parts.on.pictures) pictures.add(p);
		if (sheet.hidden) hidden.sheets++;
		// Only what holds something: Excel hides the empty rest of a sheet too.
		hidden.rows += [...parts.hiddenRows].filter((r) =>
			sheet.rows[r]?.some((v) => v !== null)
		).length;
		hidden.columns += [...parts.hiddenColumns].filter((c) =>
			sheet.rows.some((row) => (row[c] ?? null) !== null)
		).length;
	}
	const filled = (counts: Record<string, number>) =>
		Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
	const sheets = listed.flatMap(({ name }) => {
		const kind = kinds.get(name);
		return kind ? [{ name, kind }] : [];
	});
	const hides = filled(hidden);
	const out: NotShown = {
		sheets,
		...filled(on),
		// One picture, on however many sheets, is a logo: nobody misses it.
		...(pictures.size > 1 && { pictures: pictures.size }),
		...(Object.keys(hides).length && { hidden: hides }),
		...(formulas && { formulas })
	};
	return sheets.length || Object.keys(out).length > 1 ? out : undefined;
}

/** Reads every sheet of an .xlsx file that can hold a table, in the workbook's order, and says what it leaves out. */
export async function readWorkbook(
	file: ArrayBuffer | Uint8Array
): Promise<{ sheets: Sheet[]; leftOut?: NotShown }> {
	const bytes = file instanceof Uint8Array ? file : new Uint8Array(file);
	const listed = listSheets(bytes);
	const worksheets = listed.filter((s) => !s.noTable);
	const options = {
		detailed: true as const,
		// The reader stops at a sheet that is no worksheet. It takes this option without documenting it:
		// workbook.spec.ts holds it to that. By name, as its numbers may count only worksheets.
		...(worksheets.length < listed.length && {
			sheets: worksheets.map((s) => s.name)
		})
	};
	const cells =
		listed.length && !worksheets.length
			? []
			: await (
					await readXlsxFile()
				)(bytes, options);
	const parts = readSheetParts(bytes, worksheets);
	const { formats, from1904 } = parts;
	/** Tells, of each format the file defines under a number the reader goes by alone, whether it is a date's. */
	const dates = new Map(
		[...formats]
			.filter(([id]) => id < READER_KNOWS)
			.map(([id, code]) => [id, isDateFormat(code)])
	);
	const read = cells.map(({ sheet: name, cells }, i) => {
		const own = parts.sheets[i];
		const numbers = new Set<string>();
		const sheet: Sheet = {
			name,
			rows: cells.map((row, r) =>
				row.map((cell, c) => {
					const { value, formatId } = cell;
					const isDate =
						dates.size && formatId !== undefined
							? dates.get(formatId)
							: undefined;
					if (isDate === false && value instanceof Date)
						numbers.add(`${r},${c}`);
					return isDate && typeof value === 'number'
						? dateOf(value, from1904)
						: value;
				})
			),
			formats: cells.map((row) => row.map((cell) => formatCode(cell, formats))),
			...(own.hiddenRows.size && { hiddenRows: own.hiddenRows }),
			...(own.hiddenColumns.size && { hiddenColumns: own.hiddenColumns }),
			...(worksheets[i].hidden && { hidden: true as const })
		};
		withRaw(sheet, own, numbers);
		return { sheet, parts: own };
	});
	const leftOut = notShown(listed, read);
	return { sheets: read.map((r) => r.sheet), ...(leftOut && { leftOut }) };
}
