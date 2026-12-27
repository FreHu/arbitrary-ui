import { describe, expect, it } from 'vitest';
import { editValue } from '../edit';
import { locate, pathAt } from '../locate';
import { parseResponse } from '../wire';

// An activity statement as Interactive Brokers writes one: each line's section, then what the line is.
const STATEMENT = [
	'Trades,Header,DataDiscriminator,Symbol,Date/Time,Quantity,Proceeds',
	'Trades,Data,Order,AAPL,"2024-01-15, 10:30:00",50,0',
	'Trades,Data,Order,MSFT,"2024-05-10, 10:00:00",-20,8410.00',
	'Trades,SubTotal,,,,,8410.00',
	'Trades,Total,,,,,8410.00',
	'Dividends,Header,Currency,Date,Description,Amount',
	'Dividends,Data,USD,2024-02-15,AAPL Cash Dividend,12.00',
	'Dividends,Data,USD,2024-05-15,MSFT Cash Dividend,18.75',
	'Dividends,Total,,,Total,30.75',
	'Trades,Header,Asset Category,Symbol,Quantity',
	'Trades,Data,Forex,EUR.USD,1000',
	''
].join('\n');

type Statement = {
	tables: Record<string, Record<string, Record<string, unknown>[]>>;
};

describe('a statement keyed by section', () => {
	const read = parseResponse(STATEMENT, 'activity.csv');
	const { tables } = read.value as Statement;

	it('says where each table is, its rows and the file’s totals, for the page', () => {
		expect(read.tables).toEqual([
			{
				at: ['tables', 'Trades'],
				rows: ['tables', 'Trades', 'rows'],
				totals: ['tables', 'Trades', 'totals'],
				size: 2
			},
			{
				at: ['tables', 'Dividends'],
				rows: ['tables', 'Dividends', 'rows'],
				totals: ['tables', 'Dividends', 'totals'],
				size: 2
			},
			{
				at: ['tables', 'Trades 2'],
				rows: ['tables', 'Trades 2', 'rows'],
				size: 1
			}
		]);
	});

	it('reads each section as its own table, under its own header', () => {
		expect(Object.keys(tables)).toEqual(['Trades', 'Dividends', 'Trades 2']);
		expect(tables.Trades.rows).toEqual([
			{
				DataDiscriminator: 'Order',
				Symbol: 'AAPL',
				'Date/Time': '2024-01-15, 10:30:00',
				Quantity: 50,
				Proceeds: 0
			},
			{
				DataDiscriminator: 'Order',
				Symbol: 'MSFT',
				'Date/Time': '2024-05-10, 10:00:00',
				Quantity: -20,
				Proceeds: 8410
			}
		]);
		expect(tables.Dividends.rows.map((r) => r.Amount)).toEqual([12, 18.75]);
		expect(tables['Trades 2'].rows).toEqual([
			{ 'Asset Category': 'Forex', Symbol: 'EUR.USD', Quantity: 1000 }
		]);
	});

	it('keeps each section where a title written again would take another’s name', () => {
		const section = (title: string, n: number) =>
			`${title},Header,id\n${title},Data,${n}\n`;
		const text = section('Fees', 1) + section('Fees', 2) + section('Fees 2', 3);
		expect(parseResponse(text, 'a.csv').value).toEqual({
			tables: {
				Fees: { rows: [{ id: 1 }] },
				'Fees 3': { rows: [{ id: 2 }] },
				'Fees 2': { rows: [{ id: 3 }] }
			}
		});
	});

	it('keeps the totals apart from the rows, read as the rows are', () => {
		expect(tables.Trades.subtotals).toEqual([{ Proceeds: 8410 }]);
		expect(tables.Trades.totals).toEqual([{ Proceeds: 8410 }]);
		expect(tables.Dividends.totals).toEqual([
			{ Description: 'Total', Amount: 30.75 }
		]);
		expect(tables.Dividends).not.toHaveProperty('subtotals');
	});

	it('finds a cell and the way back', () => {
		const at = STATEMENT.indexOf('18.75');
		expect(pathAt(STATEMENT, at, 'csv')).toEqual([
			'tables',
			'Dividends',
			'rows',
			1,
			'Amount'
		]);
		const r = locate(
			STATEMENT,
			['tables', 'Trades 2', 'rows', 0, 'Symbol'],
			'csv'
		)!;
		expect(STATEMENT.slice(r.start, r.end)).toBe('EUR.USD');
		const total = locate(
			STATEMENT,
			['tables', 'Dividends', 'totals', 0],
			'csv'
		)!;
		expect(STATEMENT.slice(total.start, total.end)).toBe(
			'Dividends,Total,,,Total,30.75'
		);
	});

	it('edits a cell in place', () => {
		const edit = editValue(
			STATEMENT,
			['tables', 'Dividends', 'rows', 0, 'Amount'],
			'13.00',
			'csv'
		);
		expect('text' in edit && edit.text).toContain(
			'Dividends,Data,USD,2024-02-15,AAPL Cash Dividend,13.00\n'
		);
	});

	it.each([
		['one section', STATEMENT.split('\nDividends')[0]],
		[
			'a line that names no kind',
			STATEMENT.replace('Dividends,Total', 'Dividends,Summary')
		],
		['no header first', STATEMENT.split('\n').slice(1).join('\n')]
	])('reads as one table otherwise: %s', (_, text) => {
		expect(Array.isArray(parseResponse(text, 'a.csv').value)).toBe(true);
	});
});

// A statement as its first lines and its totals are written: names and values, a `Total` data row,
// sections of other widths.
const WIDER = [
	'Statement,Header,Field Name,Field Value',
	'Statement,Data,Account,DU0000001',
	'Statement,Data,Period,"October 1, 2025 - December 31, 2025"',
	'Trades,Header,Asset Category,Symbol,Quantity,Proceeds',
	'Trades,Data,STK,AAPL,10,-2251.00',
	'Trades,Data,STK,MSFT,5,-2100.00',
	'Trades,Data,Total,,,-4351.00',
	'Dividends,Header,Currency,Date,Description,Amount,Code',
	'Dividends,Data,USD,2025-11-13,AAPL Cash Dividend,1.56,',
	'Dividends,Data,Total,,,1.56,',
	''
].join('\n');

describe('a statement whose sections differ in width', () => {
	const { tables } = parseResponse(WIDER, 'activity.csv').value as {
		tables: Record<string, Record<string, unknown>>;
	};

	it('reads, the names and values as a record and the `Total` rows as totals', () => {
		expect(tables.Statement).toEqual({
			Account: 'DU0000001',
			Period: 'October 1, 2025 - December 31, 2025'
		});
		expect(tables.Trades.rows).toHaveLength(2);
		expect(tables.Trades.totals).toEqual([
			{ 'Asset Category': 'Total', Proceeds: -4351 }
		]);
		expect(tables.Dividends.totals).toHaveLength(1);
	});

	it('finds a name’s value and the way back', () => {
		const r = locate(WIDER, ['tables', 'Statement', 'Account'], 'csv')!;
		expect(WIDER.slice(r.start, r.end)).toBe('DU0000001');
		expect(pathAt(WIDER, WIDER.indexOf('DU0000001'), 'csv')).toEqual([
			'tables',
			'Statement',
			'Account'
		]);
	});
});
