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

	it.each([
		['a column per date', 'region,2024-01-31,2024-02-29\nEU,5,6\n'],
		['words alone', 'region,total\nEU,5\n'],
		['percentiles', 'metric,50%\nlatency,12\n']
	])('starts a table at a narrower header of %s', (_, second) => {
		const { tables } = parseResponse(
			`id,name,city,plan\n1,Ann,Brno,free\n\n${second}`,
			'a.csv'
		).value as Tables;
		expect(tables['table 2'].rows).toHaveLength(1);
	});

	it('keeps each table where a title written again would take another’s name', () => {
		const text =
			'People\nname,n\nAnn,1\n\nPeople\nname,n\nBob,2\n\nPeople 2\nid,city\n1,Brno\n';
		expect(parseResponse(text, 'a.csv').value).toEqual({
			tables: {
				People: { rows: [{ name: 'Ann', n: 1 }] },
				'People 3': { rows: [{ name: 'Bob', n: 2 }] },
				'People 2': { rows: [{ id: 1, city: 'Brno' }] }
			}
		});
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

// A central bank's series: its terms first, then a table of the series and one of its values.
const SERIES = [
	'"TERMS AND CONDITIONS"',
	'"https://www.example.org/terms/"',
	'Series Title: All items, all urban consumers',
	'',
	'"SERIES"',
	'"id","label","description"',
	'"FXUSDCAD","USD/CAD","Daily average exchange rate"',
	'',
	'"OBSERVATIONS"',
	'"date","FXUSDCAD"',
	'"2026-12-07","1.4239"',
	'"2026-12-08","1.4256"',
	''
].join('\n');

describe('a CSV of several tables with lines of one cell before them', () => {
	it('reads the lines as notes, and the tables after them', () => {
		const doc = parseResponse(SERIES, 'fx.csv').value as {
			notes: string[];
			tables: Record<string, { rows: unknown[] }>;
		};
		expect(doc.notes).toEqual([
			'TERMS AND CONDITIONS',
			'https://www.example.org/terms/',
			// Its commas unquoted: the line read whole all the same.
			'Series Title: All items, all urban consumers'
		]);
		expect(Object.keys(doc.tables)).toEqual(['SERIES', 'OBSERVATIONS']);
		expect(doc.tables.OBSERVATIONS.rows).toHaveLength(2);
	});

	it('finds a note’s line and a cell, and the way back', () => {
		const r = locate(SERIES, ['notes', 1], 'csv')!;
		expect(SERIES.slice(r.start, r.end)).toBe(
			'"https://www.example.org/terms/"'
		);
		expect(pathAt(SERIES, SERIES.indexOf('terms/'), 'csv')).toEqual([
			'notes',
			1
		]);
		expect(pathAt(SERIES, SERIES.indexOf('1.4256'), 'csv')).toEqual([
			'tables',
			'OBSERVATIONS',
			'rows',
			1,
			'FXUSDCAD'
		]);
	});
});

describe('a legend after a table, set off by a blank line', () => {
	it('reads as the table’s notes, not as a table of its own', () => {
		const text = [
			'id,name,amount',
			'1,a,10',
			'2,b,20',
			'3,c,30',
			'',
			'Symbol legend:',
			'..,not available for a specific reference period',
			'x,suppressed to meet the confidentiality requirements',
			''
		].join('\n');
		const doc = parseResponse(text, 'a.csv').value as Record<string, unknown>;
		expect(doc).not.toHaveProperty('tables');
		expect(doc.rows).toHaveLength(3);
		expect(doc.notes).toEqual([
			{ A: 'Symbol legend:' },
			{ A: '..', B: 'not available for a specific reference period' },
			{ A: 'x', B: 'suppressed to meet the confidentiality requirements' }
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

	const PEOPLE = 'name,email,city\nAnn,ann@example.com,Brno\n\n';
	it.each([
		['an email address', 'Bob,bob@example.com\nEve,eve@example.com\n'],
		['a link', 'Bob,https://example.com/bob\nEve,none\n'],
		['a date', 'Bob,2024-03-15\nEve,2024-03-16\n'],
		['a date in digits', 'Bob,15.03.2024\nEve,16.03.2024\n'],
		['an amount', 'Bob,€9.50\nEve,€3.00\n'],
		['a number with a comma', 'Bob,"2,566"\nEve,"2,860"\n'],
		['a last line alone, its other cells left off', 'Bob,none\n']
	])('short rows after a blank line, by %s in them', (_, more) => {
		const rows = parseResponse(PEOPLE + more, 'a.csv').value;
		expect(rows).toHaveLength(1 + more.trim().split('\n').length);
		expect(rows).toContainEqual(expect.objectContaining({ name: 'Bob' }));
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
