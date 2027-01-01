// Builds .xlsx files, for specs and the example generator: each sheet from its cells written as
// SpreadsheetML, or from a table of values with a number format per column.
import { DAY_MS } from '@arbitrary-ui/core/infer/values/time-units';
import { strToU8, zipSync } from 'fflate';
import { columnLetter } from './document';
import { own } from '@arbitrary-ui/core/infer/record';

/** Describes one sheet: its name, the `<row>` elements inside its `<sheetData>`, its merged ranges. */
export interface SheetXml {
	name: string;
	rows: string;
	/** Lists the ranges merged into one cell: `A1:E1`. */
	merged?: string[];
	/** Makes it another kind of sheet than a worksheet, with nothing on it: a chart's, a dialog's or a macro's. */
	kind?: keyof typeof OTHER_SHEETS;
	/** Lists the columns and rows hidden, from 1; `rows` says itself which are. */
	hiddenColumns?: number[];
	hiddenRows?: number[];
	/** Holds what is drawn on the sheet, as the elements inside its `<xdr:wsDr>`: for specs, no file Excel opens. */
	drawing?: string;
	/** Gives the sheet this many comments. For specs too. */
	comments?: number;
	/** Hides the sheet's tab, as Excel's Hide does. */
	hidden?: boolean;
	/** Gives each column's width in characters, from the first; Excel's default fits no date. */
	widths?: number[];
}

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL =
	'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_REL =
	'http://schemas.openxmlformats.org/package/2006/relationships';
const OFFICE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const MICROSOFT_REL = 'http://schemas.microsoft.com/office/2006/relationships';

/** Lists the kinds of sheet beside a worksheet: the type of each one's relationship and content, and its root element. */
const OTHER_SHEETS = {
	chartsheet: {
		rel: `${REL}/chartsheet`,
		content: `${OFFICE}.chartsheet+xml`,
		root: 'chartsheet'
	},
	dialogsheet: {
		rel: `${REL}/dialogsheet`,
		content: `${OFFICE}.dialogsheet+xml`,
		root: 'dialogsheet'
	},
	xlMacrosheet: {
		rel: `${MICROSOFT_REL}/xlMacrosheet`,
		content: 'application/vnd.ms-excel.macrosheet+xml',
		root: 'macrosheet'
	},
	xlIntlMacrosheet: {
		rel: `${MICROSOFT_REL}/xlIntlMacrosheet`,
		content: 'application/vnd.ms-excel.intlmacrosheet+xml',
		root: 'macrosheet'
	}
} as const;
const WORKSHEET = {
	rel: `${REL}/worksheet`,
	content: `${OFFICE}.worksheet+xml`,
	root: 'worksheet'
};
const kindOf = (s: SheetXml) => (s.kind ? OTHER_SHEETS[s.kind] : WORKSHEET);

/**
 * Builds an .xlsx file Excel opens, whose cell styles are `styles`, in order: each is a `numFmtId`
 * (`null` leaves it out, as some generators do), and a custom format takes its code from `formats`.
 * Excel refuses a package that doesn't declare each part's content type, or a stylesheet without a
 * font, the two fills it reserves and a border, so both are written as Excel writes them.
 */
export function buildXlsx(
	sheets: SheetXml[],
	{
		formats = {},
		styles = [0]
	}: { formats?: Record<number, string>; styles?: (number | null)[] } = {}
): Uint8Array<ArrayBuffer> {
	const numFmts = Object.entries(formats).map(
		([id, code]) => `<numFmt numFmtId="${id}" formatCode="${escapeXml(code)}"/>`
	);
	const xfs = styles.map(
		(id) =>
			`<xf${id === null ? '' : ` numFmtId="${id}"`} fontId="0" fillId="0" borderId="0" xfId="0"${id ? ' applyNumberFormat="1"' : ''}/>`
	);
	const sheetPart = (i: number) => `worksheets/sheet${i + 1}.xml`;
	const files: Record<string, string> = {
		'[Content_Types].xml': xml(
			`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${OFFICE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${OFFICE}.styles+xml"/>${sheets
				.map(
					(s, i) =>
						`<Override PartName="/xl/${sheetPart(i)}" ContentType="${kindOf(s).content}"/>`
				)
				.join('')}</Types>`
		),
		'_rels/.rels': xml(
			`<Relationships xmlns="${PACKAGE_REL}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
		),
		'xl/workbook.xml': xml(
			`<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${sheets
				.map(
					(s, i) =>
						`<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`
				)
				.join('')}</sheets></workbook>`
		),
		'xl/_rels/workbook.xml.rels': xml(
			`<Relationships xmlns="${PACKAGE_REL}">${sheets
				.map(
					(s, i) =>
						`<Relationship Id="rId${i + 1}" Type="${kindOf(s).rel}" Target="${sheetPart(i)}"/>`
				)
				.join(
					''
				)}<Relationship Id="rIdStyles" Type="${REL}/styles" Target="styles.xml"/></Relationships>`
		),
		'xl/styles.xml': xml(
			`<styleSheet xmlns="${NS}">${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.join('')}</numFmts>` : ''}<fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
		)
	};
	sheets.forEach((s, i) => {
		const merged = s.merged?.length
			? `<mergeCells count="${s.merged.length}">${s.merged.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
			: '';
		const hides = (s.hiddenColumns ?? [])
			.map((c) => `<col min="${c}" max="${c}" width="9" hidden="1"/>`)
			.join('');
		const beside: [type: string, path: string, body: string][] = [
			...(s.drawing === undefined
				? []
				: [
						[
							'drawing',
							`drawings/drawing${i + 1}.xml`,
							`<xdr:wsDr xmlns:xdr="d" xmlns:a="a" xmlns:c="c" xmlns:r="r">${s.drawing}</xdr:wsDr>`
						] as [string, string, string]
					]),
			...(s.comments
				? [
						[
							'comments',
							`comments${i + 1}.xml`,
							`<comments xmlns="${NS}"><commentList>${'<comment ref="A1"/>'.repeat(s.comments)}</commentList></comments>`
						] as [string, string, string]
					]
				: [])
		];
		if (beside.length)
			files[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = xml(
				`<Relationships xmlns="${PACKAGE_REL}">${beside.map(([type, path], n) => `<Relationship Id="rId${n + 1}" Type="${REL}/${type}" Target="../${path}"/>`).join('')}</Relationships>`
			);
		for (const [, path, body] of beside) files[`xl/${path}`] = xml(body);
		const cols = s.widths?.length
			? `<cols>${s.widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
			: hides && `<cols>${hides}</cols>`;
		files[`xl/${sheetPart(i)}`] = xml(
			s.kind
				? `<${kindOf(s).root} xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"/></sheetViews></${kindOf(s).root}>`
				: `<worksheet xmlns="${NS}">${cols}<sheetData>${s.rows}</sheetData>${merged}</worksheet>`
		);
	});
	// A fixed time on every entry makes the same sheets the same bytes, so a generated example
	// doesn't change on each run. Made from local fields: a zip stores local time.
	return zipSync(
		Object.fromEntries(
			Object.entries(files).map(([path, text]) => [path, strToU8(text)])
		),
		{ mtime: new Date(2026, 0, 1) }
	);
}

/** Writes a text cell, stored inline in the sheet. */
export function textCell(ref: string, text: string, style?: number): string {
	return `<c r="${ref}" t="inlineStr"${styleAttribute(style)}><is><t>${escapeXml(text)}</t></is></c>`;
}

/** Writes a number cell, with the number exactly as stored in the file. */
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
	const custom = codes.filter((c) => !Object.hasOwn(BUILT_IN, c));
	const formats = Object.fromEntries(custom.map((c, i) => [164 + i, c]));
	const idOf = (code: string) =>
		own(BUILT_IN, code) ?? 164 + custom.indexOf(code);
	// Style 0 is no format; the rest follow `codes`.
	const styles = [0, ...codes.map(idOf)];
	const styleOf = (code: string | undefined) =>
		code === undefined ? undefined : codes.indexOf(code) + 1;
	return buildXlsx(
		sheets.map((sheet) => ({
			name: sheet.name,
			widths: sheet.columns.map((column, c) => widthOf(column, sheet.rows, c)),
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

/**
 * Sizes a column to its widest cell, in characters, as a person widens one to fit: a date as its
 * format writes it, a formatted number with room for its grouping and currency sign.
 */
function widthOf(
	column: TableSheet['columns'][number],
	rows: TableSheet['rows'],
	c: number
): number {
	const shown = (v: TableSheet['rows'][number][number]) => {
		if (v instanceof Date)
			return (column.format ?? 'yyyy-mm-dd hh:mm').length + 2;
		return String(v ?? '').length + (column.format ? 4 : 0);
	};
	// A loop, not Math.max(...rows): a spread of a hundred thousand rows overflows the stack.
	let widest = column.heading.length;
	for (const r of rows) widest = Math.max(widest, shown(r[c]));
	return widest + 2;
}

/** Writes an XML part with the declaration Excel writes. */
const xml = (body: string) =>
	`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`;

function escapeXml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/"/g, '&quot;');
}
