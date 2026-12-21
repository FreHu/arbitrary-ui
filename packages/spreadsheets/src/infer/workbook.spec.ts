import readXlsxFile from 'read-excel-file/universal';
import { describe, expect, it } from 'vitest';
import { readWorkbook } from './workbook';
import { buildXlsx, numberCell, textCell } from './xlsx-build';

// Cell styles by index: each is a numFmtId; 164 and 165 are custom, the rest built in.
const GENERAL = 0;
const DATE_TIME = 1; // 164: yyyy-mm-dd hh:mm
const MONEY = 2; // 4: #,##0.00
const TEXT = 3; // 49: @
const DATE = 4; // 165: dd.mm.yyyy
const PERCENT = 5; // 9: 0%

const workbook = buildXlsx(
	[
		{
			name: 'Payments',
			rows:
				`<row r="1">${textCell('A1', 'Date')}${textCell('B1', 'Amount')}</row>`
				// 2026-01-15 09:30 as ExcelJS stores it: a hair below the exact millisecond.
				+ `<row r="2">${numberCell('A2', '46037.39583333333', DATE_TIME)}${numberCell('B2', '1254.49', MONEY)}${textCell('D2', '02134', TEXT)}</row>`
				+ `<row r="4">${numberCell('A4', '46054', DATE)}${numberCell('B4', '0.25', PERCENT)}</row>`
		},
		{
			name: 'Notes',
			rows: `<row r="1">${textCell('A1', 'Checked')}${numberCell('B1', '7', GENERAL)}</row>`
		}
	],
	{
		formats: { 164: 'yyyy-mm-dd hh:mm', 165: 'dd.mm.yyyy' },
		styles: [0, 164, 4, 49, 165, 9]
	}
);

describe('readWorkbook', () => {
	it('reads each sheet by name, in order', async () => {
		const sheets = await readWorkbook(workbook);
		expect(sheets.map((s) => s.name)).toEqual(['Payments', 'Notes']);
	});

	it('reads values, with dates to the exact minute and gaps as empty cells', async () => {
		const [payments] = await readWorkbook(workbook);
		expect(payments.rows).toEqual([
			['Date', 'Amount', null, null],
			[new Date('2026-01-15T09:30:00.000Z'), 1254.49, null, '02134'],
			[null, null, null, null],
			[new Date('2026-02-01T00:00:00.000Z'), 0.25, null, null]
		]);
	});

	it("gives each cell's format code, custom and built in, lined up with its value", async () => {
		const [payments, notes] = await readWorkbook(workbook);
		expect(payments.formats).toEqual([
			[null, null, null, null],
			['yyyy-mm-dd hh:mm', '#,##0.00', null, '@'],
			[null, null, null, null],
			['dd.mm.yyyy', '0%', null, null]
		]);
		// General is no format.
		expect(notes.formats).toEqual([[null, null]]);
	});
});

describe('the patched read-excel-file', () => {
	it('returns sheets as before when the detail is not asked for', async () => {
		const sheets = await readXlsxFile(workbook);
		expect(sheets[1]).toEqual({ sheet: 'Notes', data: [['Checked', 7]] });
	});

	it('reads a style without numFmtId as no format', async () => {
		const [sheet] = await readWorkbook(
			buildXlsx(
				[
					{
						name: 'S',
						rows: `<row r="1">${numberCell('A1', '1234.5', 0)}</row>`
					}
				],
				{ styles: [null] }
			)
		);
		expect(sheet).toEqual({ name: 'S', rows: [[1234.5]], formats: [[null]] });
	});

	it('gives the code of a custom format numbered below 164', async () => {
		const [sheet] = await readWorkbook(
			buildXlsx(
				[
					{
						name: 'S',
						rows: `<row r="1">${numberCell('A1', '1234.5', 0)}</row>`
					}
				],
				{ formats: { 100: '#,##0.000' }, styles: [100] }
			)
		);
		expect(sheet.formats).toEqual([['#,##0.000']]);
	});
});
