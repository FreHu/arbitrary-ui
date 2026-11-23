// Builds .xlsx files in specs, from each sheet's cells written as SpreadsheetML.
import { strToU8, zipSync } from 'fflate';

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
): Uint8Array {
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
	return zipSync(
		Object.fromEntries(
			Object.entries(files).map(([path, text]) => [path, strToU8(text)])
		)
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

function styleAttribute(style: number | undefined): string {
	return style === undefined ? '' : ` s="${style}"`;
}

function escapeXml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/"/g, '&quot;');
}
