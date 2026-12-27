import { install } from '@arbitrary-ui/core/plugins';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { beforeAll, describe, expect, it } from 'vitest';
import { isWorkbook, spreadsheetsCore } from '../core';
import {
	columnLetter,
	columnNames,
	dateParts,
	isTable,
	jsonCell,
	sheetTables
} from './document';
import { buildXlsx, numberCell, textCell, type SheetXml } from './xlsx-build';

describe('sheetTables', () => {
	it('names columns from the first row with a value, and leaves out empty sheets', () => {
		const tables = sheetTables([
			{
				name: 'Orders',
				rows: [
					[null, null],
					['Customer', 'Total'],
					['Ada', 12],
					['Grace', 7]
				],
				formats: [[], [], [null, '#,##0.00'], [null, '#,##0.00']]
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

	it('shows a sheet that is no CSV in a sheet as its grid, rows numbered as Excel numbers them', () => {
		const [form] = sheetTables([
			{
				name: 'Invoice',
				rows: [
					['INVOICE', null],
					[null, null],
					['Invoice no.', 'INV-1'],
					['Total', 12]
				],
				formats: []
			}
		]);
		expect(form).toEqual({
			name: 'Invoice',
			columns: ['Row', 'A', 'B'],
			records: [
				{ Row: 1, A: 'INVOICE' },
				{ Row: 2 },
				{ Row: 3, A: 'Invoice no.', B: 'INV-1' },
				{ Row: 4, A: 'Total', B: 12 }
			],
			formats: {
				A: [null, null, null, null],
				B: [null, null, null, null]
			},
			grid: true
		});
	});
});

describe('isTable', () => {
	it('takes a header from column A with no gap, rows no wider, and no empty row inside', () => {
		expect(isTable([['Customer', 'Total'], ['Ada', 12], ['Grace']])).toBe(true);
		// Empty rows above the header are fine.
		expect(isTable([[null], ['Customer', 'Total'], ['Ada', 12]])).toBe(true);
		// A title above the table.
		expect(
			isTable([
				['Report', null],
				['Customer', 'Total']
			])
		).toBe(false);
		// Tables side by side: an empty heading between.
		expect(
			isTable([
				['Product', null, 'Warehouse'],
				['Lamp', null, 'W1']
			])
		).toBe(false);
		// Tables stacked, or a footnote after a gap.
		expect(isTable([['Order'], ['SO-1'], [null], ['Return']])).toBe(false);
		// A row wider than the header.
		expect(isTable([['Customer'], ['Ada', 'note']])).toBe(false);
		// A header starting past column A.
		expect(isTable([[null, 'Region', '2025']])).toBe(false);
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
		// A binary workbook keeps its parts in xl/ as .bin, which the reader can't take.
		expect(
			isWorkbook(
				new TextEncoder().encode('PK\u0003\u0004xl/workbook.bin xl/_rels/')
			)
		).toBe(false);
	});

	it('comes with its number formats as options', async () => {
		install(spreadsheetsCore);
		const read = await readFile(new File([xlsx], 'payments.xlsx'));
		expect(read.auiOptions).toEqual({
			'$.Payments': { cellLooks: { looks: [], patterns: [], rows: [] } },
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

describe('a workbook with a chart on a sheet of its own', () => {
	beforeAll(() => install(spreadsheetsCore));
	const chart = { name: 'By month', rows: '', kind: 'chartsheet' as const };
	const opened = (sheets: SheetXml[]) =>
		readFile(new File([buildXlsx(sheets)], 'sales.xlsx'));

	it('opens with its tables and names the chart', async () => {
		const read = await opened([
			chart,
			{ name: 'Sales', rows: `<row r="1">${textCell('A1', 'Region')}</row>` }
		]);
		expect(read.error).toBeUndefined();
		expect(read.value).toHaveProperty('Sales');
		expect(read.leftOut).toEqual({
			sheets: [{ name: 'By month', kind: 'chart' }]
		});
	});

	it('says why it shows nothing where it has no table', async () => {
		const read = await opened([
			chart,
			{ name: 'Ask', rows: '', kind: 'dialogsheet' }
		]);
		expect(read.error).toBe(
			'This workbook has no table to show, only “By month” (a chart) and “Ask” (not a table).'
		);
	});
});
