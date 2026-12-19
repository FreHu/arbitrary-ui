import { describe, expect, it } from 'vitest';
import { editValue } from '../edit';
import { locate, pathAt } from '../locate';
import { parseResponse } from '../wire';

// A fitness tracker's export: a title over each table, a blank line between them.
const TRACKER = [
	'Body',
	'Date,Weight,BMI',
	'"01-02-2017","74.6","24.93"',
	'"02-02-2017","74.74","24.97"',
	'',
	'Activities',
	'Date,Calories Burned,Steps,Distance',
	'"01-02-2017","2,566","6,721","4.88"',
	'"02-02-2017","2,860","9,179","6.59"',
	''
].join('\n');

// A fund broker's export: holdings, blank lines, then transactions under a wider header.
const BROKER = [
	'Account Number,Symbol,Shares,Total Value',
	'10000001,VTSAX,52.318,6814.00',
	'10000002,VOO,8.000,4320.00',
	'',
	'',
	'Account Number,Trade Date,Transaction Type,Symbol,Net Amount',
	'10000001,2025-03-03,Buy,VTSAX,-650.00',
	'10000002,2025-04-01,Buy,VOO,-1020.00',
	''
].join('\n');

// A bank's transactions under a title line, a total at the end.
const TITLED = [
	'"Transactions for account ...123 as of 03/15/2025"',
	'"Date","Action","Amount"',
	'"03/10/2025","Sell","$2000.00"',
	'"02/09/2025","Buy","-$4960.00"',
	'"02/02/2025","Wire","$5000.00"',
	'"Transactions Total","","$2040.00",',
	''
].join('\n');

type Tables = {
	tables: Record<string, Record<string, Record<string, unknown>[]>>;
};

describe('a CSV of several tables', () => {
	it('says where each table and its rows are, for the page', () => {
		expect(parseResponse(TRACKER, 'fitbit.csv').tables).toEqual([
			{
				at: ['tables', 'Body'],
				rows: ['tables', 'Body', 'rows'],
				size: 2
			},
			{
				at: ['tables', 'Activities'],
				rows: ['tables', 'Activities', 'rows'],
				size: 2
			}
		]);
		// One table under a title, its total after it: the total for the table's footer.
		expect(parseResponse(TITLED, 'schwab.csv').tables).toEqual([
			{ at: [], rows: ['rows'], totals: ['totals'], size: 3 }
		]);
	});

	it('reads each table under its title, each with its own header', () => {
		const { tables } = parseResponse(TRACKER, 'fitbit.csv').value as Tables;
		expect(Object.keys(tables)).toEqual(['Body', 'Activities']);
		expect(tables.Body.rows[1]).toEqual({
			Date: '02-02-2017',
			Weight: 74.74,
			BMI: 24.97
		});
		expect(tables.Activities.rows[0]).toMatchObject({ Distance: 4.88 });
	});

	it('reads the same with Windows line breaks: each line break is no blank line', () => {
		const crlf = TRACKER.replaceAll('\n', '\r\n');
		const { tables } = parseResponse(crlf, 'fitbit.csv').value as Tables;
		expect(Object.keys(tables)).toEqual(['Body', 'Activities']);
		expect(tables.Body.rows).toHaveLength(2);
	});

	it('starts a table at a wider header after blank lines, numbered when untitled', () => {
		const { tables } = parseResponse(BROKER, 'vanguard.csv').value as Tables;
		expect(Object.keys(tables)).toEqual(['table 1', 'table 2']);
		expect(tables['table 1'].rows).toHaveLength(2);
		expect(tables['table 2'].rows[1]).toMatchObject({ 'Net Amount': -1020 });
	});

	it('finds a cell and the way back, and a title’s line', () => {
		const at = TRACKER.indexOf('9,179');
		expect(pathAt(TRACKER, at, 'csv')).toEqual([
			'tables',
			'Activities',
			'rows',
			1,
			'Steps'
		]);
		const r = locate(
			TRACKER,
			['tables', 'Activities', 'rows', 1, 'Steps'],
			'csv'
		)!;
		expect(TRACKER.slice(r.start, r.end)).toBe('"9,179"');
		expect(pathAt(TRACKER, TRACKER.indexOf('Activities'), 'csv')).toEqual([
			'tables',
			'Activities'
		]);
	});

	it('edits a cell in place', () => {
		const edit = editValue(
			BROKER,
			['tables', 'table 2', 'rows', 0, 'Symbol'],
			'VTI',
			'csv'
		);
		expect('text' in edit && edit.text).toContain(
			'10000001,2025-03-03,Buy,VTI,-650.00\n'
		);
	});
});

describe('a CSV of one table under a title', () => {
	const doc = parseResponse(TITLED, 'schwab.csv').value as Record<
		string,
		unknown
	>;

	it('reads the title apart from the rows, and the total apart too', () => {
		expect(doc.title).toBe('Transactions for account ...123 as of 03/15/2025');
		expect(doc.rows).toHaveLength(3);
		expect(doc.totals).toHaveLength(1);
	});

	it('finds the title, a row and the total', () => {
		const title = locate(TITLED, ['title'], 'csv')!;
		expect(TITLED.slice(title.start, title.end)).toBe(
			'"Transactions for account ...123 as of 03/15/2025"'
		);
		expect(pathAt(TITLED, TITLED.indexOf('Wire'), 'csv')).toEqual([
			'rows',
			2,
			'Action'
		]);
		expect(pathAt(TITLED, TITLED.indexOf('$2040'), 'csv')).toEqual([
			'totals',
			0,
			'Amount'
		]);
	});
});

describe('one table, as before', () => {
	it.each([
		['rows after a blank line', 'id,name\n1,Ann\n2,Bob\n\n3,Cara\n4,Dan\n'],
		[
			'the same header again after a blank line',
			'id,name\n1,Ann\n\nid,name\n2,Bob\n'
		],
		[
			'a blank line inside a quoted field',
			'id,note\n1,"first\n\nkind,size,color"\n2,x\n'
		]
	])('%s', (_, text) => {
		expect(Array.isArray(parseResponse(text, 'a.csv').value)).toBe(true);
	});

	it('details before the table stay details', () => {
		const text =
			'Account;CZ123\nBalance;100,00\n\nDate;Amount;Note\n1.1.2024;5,00;x\n';
		const doc = parseResponse(text, 'a.csv').value as Record<string, unknown>;
		expect(doc).toHaveProperty('Account');
		expect(doc).not.toHaveProperty('tables');
	});

	it('lines of a name and a value over a wider table make no table of their own', () => {
		const text =
			'IBAN;DE91 1000\nKontoname;Cash\n\nSortierung;Datum absteigend\n\n'
			+ 'Buchung;Valuta;Betrag\n26.04.2019;26.04.2019;3.784,22\n';
		expect(parseResponse(text, 'a.csv').value).not.toHaveProperty('tables');
	});
});
