// Builds .xlsx files, for specs and the example generator: each sheet from its cells written as
// SpreadsheetML, or from a table of values with a number format per column.
import { strToU8, zipSync } from 'fflate';
import { columnLetter } from './document';

/** Describes one sheet: its name and the `<row>` elements inside its `<sheetData>`. */
export interface SheetXml {
	name: string;
	rows: string;
}

/**
 * Builds an .xlsx file whose cell styles are `styles`, in order: each is a `numFmtId`, and a custom
 * format (ID 164 and up) takes its code from `formats`.
 */
export function buildXlsx(
	sheets: SheetXml[],
	{
		formats = {},
		styles = [0]
	}: { formats?: Record<number, string>; styles?: number[] } = {}
): Uint8Array<ArrayBuffer> {
	const numFmts = Object.entries(formats)
		.map(
			([id, code]) =>
				`<numFmt numFmtId="${id}" formatCode="${escapeXml(code)}"/>`
		)
		.join('');
	const xfs = styles
		.map((id) => `<xf numFmtId="${id}" applyNumberFormat="1"/>`)
		.join('');
	const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
	const rel =
		'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
	const files: Record<string, string> = {
		'[Content_Types].xml': `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>`,
		'_rels/.rels': `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
		'xl/workbook.xml': `<?xml version="1.0"?><workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets
			.map(
				(s, i) =>
					`<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
			)
			.join('')}</sheets></workbook>`,
		'xl/_rels/workbook.xml.rels': `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
			.map(
				(_, i) =>
					`<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
			)
			.join(
				''
			)}<Relationship Id="rIdStyles" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
		'xl/styles.xml': `<?xml version="1.0"?><styleSheet xmlns="${ns}"><numFmts>${numFmts}</numFmts><cellStyleXfs><xf numFmtId="0"/></cellStyleXfs><cellXfs>${xfs}</cellXfs></styleSheet>`
	};
	sheets.forEach((s, i) => {
		files[`xl/worksheets/sheet${i + 1}.xml`] =
			`<?xml version="1.0"?><worksheet xmlns="${ns}"><sheetData>${s.rows}</sheetData></worksheet>`;
	});
	// A fixed time on every entry makes the same sheets the same bytes, so a generated example
	// doesn't change on each run.
	return zipSync(
		Object.fromEntries(
			Object.entries(files).map(([path, text]) => [path, strToU8(text)])
		),
		{ mtime: '2026-01-01T00:00:00Z' }
	);
}

/** Writes a text cell, stored inline in the sheet. */
export function textCell(ref: string, text: string, style?: number): string {
	return `<c r="${ref}" t="inlineStr"${styleAttribute(style)}><is><t>${escapeXml(text)}</t></is></c>`;
}

/** Writes a number cell, with the number exactly as the file stores it. */
export function numberCell(
	ref: string,
	stored: string,
	style?: number
): string {
	return `<c r="${ref}"${styleAttribute(style)}><v>${stored}</v></c>`;
}

/** Writes a TRUE or FALSE cell. */
export function booleanCell(ref: string, value: boolean): string {
	return `<c r="${ref}" t="b"><v>${value ? 1 : 0}</v></c>`;
}

/** Describes a sheet as a table: its columns' headings and number formats, and its rows' values. */
export interface TableSheet {
	name: string;
	columns: { heading: string; format?: string }[];
	rows: (string | number | boolean | Date | null)[][];
}

/** Lists the built-in formats Excel names by number alone, as it writes them. */
const BUILT_IN: Record<string, number> = {
	'0': 1,
	'0.00': 2,
	'#,##0': 3,
	'#,##0.00': 4,
	'0%': 9,
	'0.00%': 10,
	'@': 49
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Counts the days from Excel's day 0 (1899-12-30, past its 1900 leap-year bug) to 1970-01-01. */
const UNIX_EPOCH_SERIAL = 25569;

/**
 * Builds an .xlsx file from tables: headings in the first row, then the rows. A date is stored as
 * Excel stores it, a serial day count with its wall-clock time in UTC.
 */
export function tableXlsx(sheets: TableSheet[]): Uint8Array<ArrayBuffer> {
	const codes = [
		...new Set(sheets.flatMap((s) => s.columns.flatMap((c) => c.format ?? [])))
	];
	const custom = codes.filter((c) => !(c in BUILT_IN));
	const formats = Object.fromEntries(custom.map((c, i) => [164 + i, c]));
	const idOf = (code: string) => BUILT_IN[code] ?? 164 + custom.indexOf(code);
	// Style 0 is no format; the rest follow `codes`.
	const styles = [0, ...codes.map(idOf)];
	const styleOf = (code: string | undefined) =>
		code === undefined ? undefined : codes.indexOf(code) + 1;
	return buildXlsx(
		sheets.map((sheet) => ({
			name: sheet.name,
			rows: [sheet.columns.map((c) => c.heading), ...sheet.rows]
				.map((row, r) => {
					const cells = row.map((value, c) => {
						const ref = `${columnLetter(c)}${r + 1}`;
						const style =
							r === 0 ? undefined : styleOf(sheet.columns[c].format);
						if (value === null) return '';
						if (typeof value === 'boolean') return booleanCell(ref, value);
						if (typeof value === 'string') return textCell(ref, value, style);
						const n =
							value instanceof Date
								? value.getTime() / DAY_MS + UNIX_EPOCH_SERIAL
								: value;
						return numberCell(ref, String(n), style);
					});
					return `<row r="${r + 1}">${cells.join('')}</row>`;
				})
				.join('')
		})),
		{ formats, styles }
	);
}

function styleAttribute(style: number | undefined): string {
	return style === undefined ? '' : ` s="${style}"`;
}

function escapeXml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/"/g, '&quot;');
}
