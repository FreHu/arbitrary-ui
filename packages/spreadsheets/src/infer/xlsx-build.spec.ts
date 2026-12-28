import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildXlsx, textCell } from './xlsx-build';

// Excel refuses a file it finds wanting ("file format is not valid") where the reader reads it fine,
// so these hold the builder to what Excel was seen to need. Checked by opening its files in Excel 16.
describe('buildXlsx', () => {
	const parts = unzipSync(
		buildXlsx(
			[
				{ name: 'One', rows: `<row r="1">${textCell('A1', 'a')}</row>` },
				{ name: 'Two', rows: '', hidden: true, merged: ['A1:B1'], widths: [20] }
			],
			{ formats: { 164: 'dd.mm.yyyy' }, styles: [0, 164] }
		)
	);
	const part = (path: string) => strFromU8(parts[path]);

	it('declares the content type of the workbook, its styles and every sheet', () => {
		const types = part('[Content_Types].xml');
		for (const name of [
			'/xl/workbook.xml',
			'/xl/styles.xml',
			'/xl/worksheets/sheet1.xml',
			'/xl/worksheets/sheet2.xml'
		])
			expect(types).toContain(`PartName="${name}"`);
	});

	it('writes a stylesheet with the font, fills and border Excel requires', () => {
		const styles = part('xl/styles.xml');
		expect(styles).toMatch(/<fonts count="1"><font>/);
		expect(styles).toContain('patternType="gray125"');
		expect(styles).toMatch(/<borders count="1"><border>/);
		expect(styles).toContain(
			'<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
		);
	});

	it('writes widths before the rows and merged ranges after them, and hides a sheet', () => {
		expect(part('xl/worksheets/sheet2.xml')).toMatch(
			/<cols>.*<\/cols><sheetData>.*<\/sheetData><mergeCells count="1"><mergeCell ref="A1:B1"\/>/
		);
		expect(part('xl/workbook.xml')).toContain(
			'name="Two" sheetId="2" state="hidden"'
		);
	});
});

it('stamps every part 2026-01-01 00:00, in any time zone', () => {
	const file = new DataView(buildXlsx([{ name: 'One', rows: '' }]).buffer);
	// A zip entry's header holds its time at byte 10 and its date at byte 12, as DOS wrote them.
	expect(file.getUint16(10, true)).toBe(0);
	expect(file.getUint16(12, true)).toBe(((2026 - 1980) << 9) | (1 << 5) | 1);
});
