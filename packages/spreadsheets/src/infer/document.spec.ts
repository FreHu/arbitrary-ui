import { install } from '@arbitrary-ui/core/plugins';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { describe, expect, it } from 'vitest';
import { isWorkbook, spreadsheetsCore } from '../core';
import {
	columnLetter,
	columnNames,
	dateParts,
	groupedHeader,
	jsonCell,
	sheetTables
} from './document';
import { buildXlsx, numberCell, textCell } from './xlsx-build';

describe('sheetTables', () => {
	it('names columns from the first row with a value, and leaves out empty rows and sheets', () => {
		const tables = sheetTables([
			{
				name: 'Orders',
				rows: [
					[null, null],
					['Customer', 'Total'],
					['Ada', 12],
					[null, null],
					['Grace', 7]
				],
				formats: [[], [], [null, '#,##0.00'], [], [null, '#,##0.00']]
			},
			{ name: 'Empty', rows: [], formats: [] }
		]);
		expect(tables).toEqual([
			{
				name: 'Orders',
				columns: ['Customer', 'Total'],
				records: [
					{ Customer: 'Ada', Total: 12 },
					{ Customer: 'Grace', Total: 7 }
				],
				formats: { Customer: [null, null], Total: ['#,##0.00', '#,##0.00'] }
			}
		]);
	});

	it('reads a header two rows deep as one: each group before its own name', () => {
		const [t] = sheetTables([
			{
				name: 'Revenue',
				rows: [
					[null, 2025, null, 2026, null],
					['Region', 'H1', 'H2', 'H1', 'H2'],
					['North', 62000, 65500, 74250, 81750]
				],
				formats: []
			}
		]);
		expect(t.columns).toEqual([
			'Region',
			'2025 H1',
			'2025 H2',
			'2026 H1',
			'2026 H2'
		]);
		expect(t.records).toEqual([
			{
				Region: 'North',
				'2025 H1': 62000,
				'2025 H2': 65500,
				'2026 H1': 74250,
				'2026 H2': 81750
			}
		]);
	});
});

describe('groupedHeader', () => {
	it('takes no title for a group, and no first row of data for names', () => {
		// A title sits in the first cell.
		expect(
			groupedHeader(['Sales report', null, null], ['Region', 'Jan', 'Feb'])
		).toBeUndefined();
		// Below the groups, numbers: data, not names.
		expect(
			groupedHeader([null, 'Q1', null, 'Q2', null], ['North', 1, 2, 3, 4])
		).toBeUndefined();
		// A group over one column is no merged group.
		expect(
			groupedHeader([null, 'A', 'B'], ['Region', 'x', 'y'])
		).toBeUndefined();
	});
});

describe('columnNames', () => {
	it("gives a blank heading its column's letter and a repeated one a number", () => {
		expect(columnNames(['Amount', null, ' ', 'Amount', 2026])).toEqual([
			'Amount',
			'B',
			'C',
			'Amount 2',
			'2026'
		]);
	});

	it('spells columns past Z as Excel does', () => {
		expect([0, 25, 26, 51, 701, 702].map(columnLetter)).toEqual([
			'A',
			'Z',
			'AA',
			'AZ',
			'ZZ',
			'AAA'
		]);
	});
});

describe('jsonCell', () => {
	const at = new Date('2026-01-15T09:30:00.000Z');

	it('writes a date as ISO text, cut to what its format shows, with no time zone', () => {
		expect(jsonCell(at, 'dd.mm.yyyy')).toBe('2026-01-15');
		expect(jsonCell(at, 'yyyy-mm-dd hh:mm')).toBe('2026-01-15T09:30:00');
		expect(jsonCell(at, 'h:mm AM/PM')).toBe('09:30:00');
		expect(jsonCell(at, null)).toBe('2026-01-15T09:30:00');
	});

	it('keeps other values as they are', () => {
		expect([
			jsonCell('02134', '@'),
			jsonCell(0.25, '0%'),
			jsonCell(true, null)
		]).toEqual(['02134', 0.25, true]);
	});
});

describe('dateParts', () => {
	it("tells minutes from months, and ignores quoted text and brackets' contents", () => {
		expect(dateParts('mmm-yy')).toEqual({ date: true, time: false });
		expect(dateParts('mm:ss')).toEqual({ date: false, time: true });
		expect(dateParts('[$-409]d"th of" mmmm')).toEqual({
			date: true,
			time: false
		});
		expect(dateParts('[h]:mm:ss')).toEqual({ date: false, time: true });
	});
});

describe('a workbook file', () => {
	const xlsx = buildXlsx(
		[
			{
				name: 'Payments',
				rows:
					`<row r="1">${textCell('A1', 'Paid on')}${textCell('B1', 'Amount')}</row>`
					+ `<row r="2">${numberCell('A2', '46054', 1)}${numberCell('B2', '1254.49', 2)}</row>`
			}
		],
		{ formats: { 164: 'dd.mm.yyyy' }, styles: [0, 164, 4] }
	);

	it('is told apart from other ZIP files by its first bytes', () => {
		expect(isWorkbook(xlsx)).toBe(true);
		expect(
			isWorkbook(new TextEncoder().encode('PK\u0003\u0004word/document.xml'))
		).toBe(false);
		expect(isWorkbook(new TextEncoder().encode('{"xl/": 1}'))).toBe(false);
	});

	it('comes with its number formats as options', async () => {
		install(spreadsheetsCore);
		const read = await readFile(new File([xlsx], 'payments.xlsx'));
		expect(read.auiOptions).toEqual({
			'$.Payments[]["Paid on"]': { dateFormat: 'date' },
			'$.Payments[].Amount': { format: 'number', decimals: 2 }
		});
	});

	it('opens as a table per sheet', async () => {
		install(spreadsheetsCore);
		const read = await readFile(new File([xlsx], 'payments.xlsx'));
		expect(read.value).toEqual({
			Payments: [{ 'Paid on': '2026-02-01', Amount: 1254.49 }]
		});
	});
});
