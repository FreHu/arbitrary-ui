// Reads an .xlsx workbook into its sheets' rows, with each cell's number format.
//
// `read-excel-file` is patched (`patches/read-excel-file+*.patch` at the repo root) to return the
// formats and to round dates to the millisecond, until upstream ships both. The `universal` entry
// parses on the page's own thread: the `browser` one starts a worker from a `blob:` URL.
// Loaded when a workbook is read: a page that shows no workbook loads none of the reader.
const readXlsxFile = async () =>
	(await import('read-excel-file/universal')).default;

/** Holds a cell's value as stored in the workbook: dates as `Date`, formulas as their saved result. */
export type CellValue = string | number | boolean | Date | null;

/** Holds one sheet: its name, its rows, and each cell's number format code lined up with them. */
export interface Sheet {
	name: string;
	rows: CellValue[][];
	/** Holds each cell's format code (`#,##0.00`, `dd.mm.yyyy`, `@`), or `null` where it has none. */
	formats: (string | null)[][];
}

/** Reads every sheet of an .xlsx file, in the workbook's order. */
export async function readWorkbook(
	bytes: ArrayBuffer | Uint8Array
): Promise<Sheet[]> {
	const sheets = await (await readXlsxFile())(bytes, { formats: true });
	return sheets.map(({ sheet, data, formats }) => ({
		name: sheet,
		rows: data,
		formats: formats ?? data.map((row) => row.map(() => null))
	}));
}
