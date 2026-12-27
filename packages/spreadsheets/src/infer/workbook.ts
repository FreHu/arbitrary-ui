// Reads an .xlsx workbook into its sheets' rows, with each cell's number format.
//
// `read-excel-file`'s `detailed` output gives each cell's format: the code of a custom one, the ID of
// a built-in one, which `BUILT_IN_FORMATS` turns into its code.
//
// The `universal` entry parses on the page's own thread; fflate unzips a workbook over 512 KB in
// `blob:` workers, which each host's policy allows. The `browser` entry starts a worker of its own
// from a `blob:` URL.
import { localName } from '@arbitrary-ui/core/infer/formats/xml-formats';
import { parseTree, type Element } from '@arbitrary-ui/core/infer/formats/xml';
import type { LeftOutSheet } from '@arbitrary-ui/core/plugins';
import { strFromU8, unzipSync } from 'fflate';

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

const WORKBOOK = 'xl/workbook.xml';
const RELATIONSHIPS = 'xl/_rels/workbook.xml.rels';

/**
 * Lists the kinds of sheet that hold no table, by the last word of their relationship's type: a chart, a
 * dialog (ECMA-376 Part 1, §12.3), and Excel 4.0's macros (MS-OFFMACRO2, §2.2.1). A kind not listed is
 * read as a worksheet, so a sheet with data never goes missing in silence.
 */
const NO_TABLE: Readonly<Record<string, LeftOutSheet['kind']>> = {
	chartsheet: 'chart',
	dialogsheet: 'noTable',
	xlMacrosheet: 'noTable',
	xlIntlMacrosheet: 'noTable'
};

/** Finds an attribute by its name without the prefix, which the file picks: `r:id`. */
const attribute = (el: Element, name: string) =>
	el.attributes.find(([key]) => localName(key) === name)?.[1];

/** Collects the elements called `name` anywhere under `el`. */
const elementsNamed = (el: Element, name: string): Element[] =>
	el.children.flatMap((c) =>
		localName(c.name) === name ? [c] : elementsNamed(c, name)
	);

/** Decodes `_x000D_` in a name, as the reader does (ECMA-376 Part 1, §22.9.2.19): sheets are asked for by name. */
const unescaped = (name: string) =>
	name.replace(/_x([\da-f]{4})_/gi, (_, hex: string) =>
		String.fromCharCode(parseInt(hex, 16))
	);

/** Unzips the two parts that list the sheets; none of a file that doesn't unzip, which the reader words better. */
function listingParts(bytes: Uint8Array): Record<string, Uint8Array> {
	try {
		return unzipSync(bytes, {
			filter: ({ name }) => name === WORKBOOK || name === RELATIONSHIPS
		});
	} catch {
		return {};
	}
}

/** Sorts a workbook's sheets into those to read, by name, and those that hold no table. */
function sheetKinds(bytes: Uint8Array): {
	toRead: string[];
	leftOut: LeftOutSheet[];
} {
	const parts = listingParts(bytes);
	const toRead: string[] = [];
	const leftOut: LeftOutSheet[] = [];
	if (!(WORKBOOK in parts && RELATIONSHIPS in parts))
		return { toRead, leftOut };
	const read = (path: string) => parseTree(strFromU8(parts[path]));
	const types = new Map(
		elementsNamed(read(RELATIONSHIPS), 'Relationship').map((r) => [
			attribute(r, 'Id'),
			attribute(r, 'Type')?.split('/').at(-1) ?? ''
		])
	);
	for (const sheet of elementsNamed(read(WORKBOOK), 'sheet')) {
		const name = unescaped(attribute(sheet, 'name') ?? '');
		const type = types.get(attribute(sheet, 'id')) ?? '';
		if (Object.hasOwn(NO_TABLE, type))
			leftOut.push({ name, kind: NO_TABLE[type] });
		else toRead.push(name);
	}
	return { toRead, leftOut };
}

/** Reads every sheet of an .xlsx file that can hold a table, in the workbook's order, and names the others. */
export async function readWorkbook(
	bytes: ArrayBuffer | Uint8Array
): Promise<{ sheets: Sheet[]; leftOut: LeftOutSheet[] }> {
	const { toRead, leftOut } = sheetKinds(
		bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
	);
	const options = {
		detailed: true as const,
		// The reader stops at a sheet that is no worksheet. It takes this option without documenting it:
		// workbook.spec.ts holds it to that. By name, as its numbers may count only worksheets.
		...(leftOut.length > 0 && { sheets: toRead })
	};
	const read =
		leftOut.length && !toRead.length
			? []
			: await (
					await readXlsxFile()
				)(bytes, options);
	const sheets = read.map(({ sheet, cells }) => ({
		name: sheet,
		rows: cells.map((row) => row.map((cell) => cell.value)),
		formats: cells.map((row) => row.map(formatCode))
	}));
	return { sheets, leftOut };
}
