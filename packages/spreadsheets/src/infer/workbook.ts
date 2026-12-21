// Reads an .xlsx workbook into its sheets' rows, with each cell's number format.
//
// `read-excel-file`'s `detailed` output gives each cell's format: the code of a custom one, the ID of
// a built-in one, which `BUILT_IN_FORMATS` turns into its code. It is patched
// (`patches/read-excel-file+*.patch` at the repo root) where that output falls short: a style
// without `numFmtId` throws, and a custom code under an ID below 164 comes back as the bare ID. Drop
// the patch once upstream handles both.
//
// The `universal` entry parses on the page's own thread; fflate unzips a workbook over 512 KB in
// `blob:` workers, which each host's policy allows. The `browser` entry starts a worker of its own
// from a `blob:` URL.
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

/** Finds a cell's format code, or returns `null` when it has none or uses General. */
function formatCode({
	format,
	formatId
}: {
	format?: string;
	formatId?: number;
}): string | null {
	if (format) return format === 'General' ? null : format;
	return formatId === undefined ? null : (BUILT_IN_FORMATS[formatId] ?? null);
}

/** Reads every sheet of an .xlsx file, in the workbook's order. */
export async function readWorkbook(
	bytes: ArrayBuffer | Uint8Array
): Promise<Sheet[]> {
	const sheets = await (await readXlsxFile())(bytes, { detailed: true });
	return sheets.map(({ sheet, cells }) => ({
		name: sheet,
		rows: cells.map((row) => row.map((cell) => cell.value)),
		formats: cells.map((row) => row.map(formatCode))
	}));
}
