import Papa from '../../vendor/papaparse/papaparse';
import { describe, expect, it } from 'vitest';
import { exampleText } from '../../examples-testing';
import {
	headerReadings,
	looksDelimited,
	parseDelimited,
	readsAsProse,
	tableOptions,
	typedRows,
	widenedHead
} from './csv';

/** Holds the byte-order mark spreadsheet exports start with. */
const BOM = String.fromCharCode(0xfeff);
const withoutBomForSpec = (text: string) =>
	text.startsWith(BOM) ? text.slice(1) : text;

describe('parseDelimited', () => {
	it('reads the last cell of a file cut off inside its quotes as the text it holds', () => {
		const { rows } = parseDelimited(
			'id,fact\n926,"{""by"":""support""}"\n946,"{""by"":""customer"",""quote"":""There was no man'
		);
		expect(rows).toEqual([
			{ id: 926, fact: '{"by":"support"}' },
			{ id: 946, fact: '{"by":"customer","quote":"There was no man' }
		]);
	});

	it('rows keyed by the header; columns convert only when every value agrees', () => {
		const { rows, delimiter } = parseDelimited(
			`${BOM}id,zip,amount,paid,note,placed\n`
				+ `1,02134,12.5,true,"Hello, world",2026-05-01\n`
				+ `2,10115,7,FALSE,,2026-05-02\n`
		);
		expect(delimiter).toBe(',');
		expect(rows).toEqual([
			{
				id: 1,
				zip: '02134',
				amount: 12.5,
				paid: true,
				note: 'Hello, world',
				placed: '2026-05-01'
			},
			{
				id: 2,
				zip: '10115',
				amount: 7,
				paid: false,
				// A blank cell is no field.
				placed: '2026-05-02'
			}
		]);
	});
	it('a column of versions stays as written: 1.10 is not 1.1', () => {
		const { rows } = parseDelimited(
			'version,appVersion,size\n1.10,2.0,1.10\n10.20,3.00,2.00\n'
		);
		expect(rows).toEqual([
			{
				version: '1.10',
				appVersion: '2.0',
				size: 1.1
			},
			{
				version: '10.20',
				appVersion: '3.00',
				size: 2
			}
		]);
	});
	it('a column named release holds versions, dates or words, and its plural a count', () => {
		const read = (name: string, ...cells: string[]) =>
			parseDelimited(
				[`n,${name}`, ...cells.map((c) => `1,${c}`)].join('\n')
			).rows.map((r) => r[name]);
		expect(read('Release', '1.9', '1.10')).toEqual(['1.9', '1.10']);
		expect(read('release', '15.03.2024', '1.4.2024')).toEqual([
			'2024-03-15',
			'2024-04-01'
		]);
		expect(read('release', 'stable', 'beta')).toEqual(['stable', 'beta']);
		expect(read('releases', '3', '12')).toEqual([3, 12]);
		expect(read('release_date', '15.03.2024')).toEqual(['2024-03-15']);
	});

	it('numbers read as numbers however their decimals vary; versions by their header or the version option alone', () => {
		const text =
			'Datasheet,amount,price,reading\n1.10,1643.90,12.50,12.0\n2.0,1643.9,3.00,13.5\n1.2,12,7.10,14.25\n';
		const { rows } = parseDelimited(text);
		// Trailing zeros beside numbers without them, as a hand-kept sheet writes amounts: still numbers.
		expect(rows.map((r) => r.Datasheet)).toEqual([1.1, 2, 1.2]);
		expect(rows.map((r) => r.amount)).toEqual([1643.9, 1643.9, 12]);
		expect(rows.map((r) => r.price)).toEqual([12.5, 3, 7.1]);
		expect(rows.map((r) => r.reading)).toEqual([12, 13.5, 14.25]);
		// Formatted as versions in the aui file, the column stays as written.
		const named = parseDelimited(text, { versions: ['Datasheet'] }).rows;
		expect(named.map((r) => r.Datasheet)).toEqual(['1.10', '2.0', '1.2']);
		expect(named.map((r) => r.amount)).toEqual([1643.9, 1643.9, 12]);
	});
	it('a column named for a code or a revision keeps its digits: 7412.20 is a customs code', () => {
		const { rows } = parseDelimited(
			'Customs code,Rev.,zipCode\n7412.20,3,10115\n3917.40,4,60601\n'
		);
		expect(rows).toEqual([
			{
				'Customs code': '7412.20',
				'Rev.': '3',
				zipCode: '10115'
			},
			{
				'Customs code': '3917.40',
				'Rev.': '4',
				zipCode: '60601'
			}
		]);
	});
	it('long IDs stay text; a JSON cell stays text for the renderer to open', () => {
		const { rows } = parseDelimited(
			'order,meta\n12345678901234567890,"{""source"": ""web""}"\n'
		);
		expect(rows[0]).toEqual({
			order: '12345678901234567890',
			meta: '{"source": "web"}'
		});
	});
	it('tabs and semicolons; comma decimals only where commas don’t separate fields', () => {
		expect(parseDelimited('a\tb\n1\tx\n').rows).toEqual([{ a: 1, b: 'x' }]);
		expect(parseDelimited('price;city\n1,5;Brno\n2,25;Praha\n').rows).toEqual([
			{ price: 1.5, city: 'Brno' },
			{ price: 2.25, city: 'Praha' }
		]);
	});
	it('numbers as a spreadsheet in the reader’s language writes them', () => {
		expect(
			parseDelimited('částka;město\n1 234,50;Brno\n-12,5;Praha\n').rows
		).toEqual([
			{ částka: 1234.5, město: 'Brno' },
			{ částka: -12.5, město: 'Praha' }
		]);
		expect(
			parseDelimited('amount,city\n"1,234.50",Boston\n"12,345,678",Austin\n')
				.rows
		).toEqual([
			{ amount: 1234.5, city: 'Boston' },
			{ amount: 12345678, city: 'Austin' }
		]);
		// In a comma-separated file a comma in a cell lists things.
		expect(parseDelimited('id,sizes\n1,"1,5"\n2,"2,25"\n').rows).toEqual([
			{ id: 1, sizes: '1,5' },
			{ id: 2, sizes: '2,25' }
		]);
	});
	it('a column given a separator reads as lists; nothing splits without one', () => {
		const text =
			'id,tags,note\n'
			+ '1,gift;priority,"Call first; use the side door"\n'
			+ '2,wholesale,Leave at the desk\n'
			+ '3,,ok\n';
		const { rows } = parseDelimited(text, { lists: { tags: ';' } });
		expect(rows.map((r) => r.tags)).toEqual([
			['gift', 'priority'],
			['wholesale'],
			undefined
		]);
		expect(rows[0].note).toBe('Call first; use the side door');
		expect(parseDelimited(text).rows[0].tags).toBe('gift;priority');
	});
	it('a list’s items lose the spaces around them and an empty one; numbers in it stay text', () => {
		const { rows } = parseDelimited('id,sizes\n1, 10 | 12 ||14 \n2,8\n', {
			lists: { sizes: '|' }
		});
		expect(rows.map((r) => r.sizes)).toEqual([['10', '12', '14'], ['8']]);
	});
	it('text keeps the spaces around it; a cell of spaces is missing; numbers lose theirs', () => {
		const { rows } = parseDelimited('name,n\n" Ann ", 1\nBob,2\n"  ",3\n');
		expect(rows).toEqual([
			{ name: ' Ann ', n: 1 },
			{ name: 'Bob', n: 2 },
			{ n: 3 }
		]);
	});
	it('each column splits at its own separator, and a detail before the table never does', () => {
		const { rows } = parseDelimited(
			'tags,note,code\na|b,Ask Jana | reception,x;y\nc,ok,z\n',
			{ lists: { tags: '|', code: ';' } }
		);
		expect(rows[0]).toEqual({
			tags: ['a', 'b'],
			note: 'Ask Jana | reception',
			code: ['x', 'y']
		});
		expect(rows[1]).toEqual({ tags: ['c'], note: 'ok', code: ['z'] });
	});
	it('blank and repeated headers get names', () => {
		expect(Object.keys(parseDelimited('a,,a\n1,2,3\n').rows[0])).toEqual([
			'a',
			'column 2',
			'a (2)'
		]);
		// A number a header has already is passed over: two columns of one key are one.
		expect(parseDelimited('total,total,total (2)\n1,2,3\n').rows[0]).toEqual({
			total: 1,
			'total (3)': 2,
			'total (2)': 3
		});
	});

	it('reads the rows Papa’s own delimiter guess and blank-line skipping read', async () => {
		const long = 'x'.repeat(150_000);
		const rows = (n: number, row: (i: number) => string) =>
			Array.from({ length: n }, (_, i) => row(i)).join('\n');
		const texts = [
			...(await Promise.all(
				[
					'tables/csv-export.csv',
					'blocks/how-values-show/register.csv',
					'fixtures/price-list-changes/price-list.2026-09.csv'
				].map(exampleText)
			)),
			'a\tb\n1\t2\n',
			'a;b\n1,5;2\n',
			'a|b|c\n1|2|3\n',
			`${BOM}a,b\r\n1,"two\r\nlines"\r\n\r\n  ,  \r\n3,4\r\n`,
			'a,b\n\n \t\n1,2\n,\n',
			'only\none\ncolumn\n',
			'a,b\n1\n2,3,4\n',
			// The first ten rows past a megabyte: Papa guesses as it does.
			`a;b\n${rows(12, (i) => `${long};${i}`)}`,
			// No quote in the first megabyte, one after it.
			`a,b\n${rows(30_000, (i) => `${i},${'y'.repeat(40)}`)}\n"q,uoted",1\n`
		];
		for (const text of texts) {
			const r = Papa.parse<string[]>(withoutBomForSpec(text), {
				skipEmptyLines: 'greedy'
			});
			const [head = [], ...body] = r.data;
			// What a reader is told about (a row wider than the header) is beside the rows Papa reads; the
			// fields past the header show in columns named by their place.
			const read = { ...parseDelimited(text), problems: undefined };
			expect(read, text.slice(0, 40)).toEqual({
				...typedRows(widenedHead(head, body), body, r.meta.delimiter),
				delimiter: r.meta.delimiter
			});
		}
	});
	it('a __proto__ header is a field like any other', () => {
		const [row] = parseDelimited('__proto__,a\nx,1\n').rows;
		expect(Object.keys(row)).toEqual(['__proto__', 'a']);
		expect(row['__proto__']).toBe('x');
		expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
	});
});

describe('headerReadings', () => {
	it('names the columns as each way of reading does, and says which is guessed', () => {
		const texts = [
			['1,google.com\n2,cloudflare.com\n', false],
			['id,name,name\n1,a,b,past\n', true],
			['sep=;\n;x\n1;2\n', true]
		] as const;
		for (const [text, guess] of texts) {
			const read = headerReadings(text);
			expect(read).toEqual({
				named: parseDelimited(text, { header: true }).names,
				numbered: parseDelimited(text, { header: false }).names,
				guess
			});
		}
	});
});

describe('written decimals', () => {
	const decimals = (text: string) => parseDelimited(text).decimals;

	it('a column of numbers all written with the same decimals keeps how many', () => {
		expect(
			decimals('date,value,qty\n2024-01-01,1004.40,3\n2024-01-02,148.00,12\n')
		).toEqual({ value: 2 });
		expect(decimals('price\n12.5\n3.0\n')).toEqual({ price: 1 });
		// Blank cells say nothing.
		expect(decimals('a,b\n1.250,x\n,y\n0.500,z\n')).toEqual({ a: 3 });
	});

	it('as a spreadsheet in the reader’s language writes them, groups not counted', () => {
		expect(decimals('částka;město\n1 234,50;Brno\n-12,00;Praha\n')).toEqual({
			částka: 2
		});
		expect(
			decimals('amount,city\n"1,234.50",Boston\n"12,345,678.00",Austin\n')
		).toEqual({ amount: 2 });
		expect(
			decimals('amount,city\n"1,234",Boston\n"12,345,678",Austin\n')
		).toEqual({});
	});

	it('none where the decimals differ, there are none, or the column isn’t numbers', () => {
		expect(decimals('a\n12.5\n3.25\n')).toEqual({});
		expect(decimals('a\n12\n3\n')).toEqual({});
		expect(decimals('a\n1.50\nabout 2\n')).toEqual({});
		// Versions, kept as text.
		expect(decimals('version\n1.10\n1.20\n')).toEqual({});
	});
});

describe('headings', () => {
	it('a header with a space or a sign in it was written for readers', () => {
		for (const h of ['Value (CZK)', 'Unit price', '% change', 'cena/kus'])
			expect(readsAsProse(h), h).toBe(true);
		for (const h of [
			'unit_price',
			'UnitPrice',
			'Date',
			'SKU_code',
			'e-mail',
			// Letters and marks of any script are letters.
			'číslo',
			'Größe',
			'c\u030císlo',
			'金额',
			'сумма_заказа'
		])
			expect(readsAsProse(h), h).toBe(false);
	});

	it('options a table’s rows with the headings written for readers and the decimals written', () => {
		const read = parseDelimited(
			'Value (CZK),unit_price,Date,,note\n1004.40,2.5,2024-01-01,1,x\n148.00,3.25,2024-01-02,2,y\n'
		);
		expect(tableOptions([], read, readsAsProse)).toEqual({
			'$[]["Value (CZK)"]': { label: 'Value (CZK)', sourceDecimals: 2 }
		});
		// Every heading a markdown table writes is for readers; one a key would read the same
		// needs no label, nor one no one wrote.
		expect(tableOptions(['blocks', 1, 'rows'], read, () => true)).toEqual({
			'$.blocks[1].rows[]["Value (CZK)"]': {
				label: 'Value (CZK)',
				sourceDecimals: 2
			},
			'$.blocks[1].rows[].unit_price': { label: 'unit_price' },
			'$.blocks[1].rows[].note': { label: 'note' }
		});
	});
});

describe('dates written as digits', () => {
	it('a column of day-first dates reads as ISO ones, a date-time with its time', () => {
		const { rows } = parseDelimited(
			'when;due\n15.03.2024 14:30;15. 3. 2024\n01.04.2024 09:05;1. 4. 2024\n'
		);
		expect(rows).toEqual([
			{ when: '2024-03-15T14:30', due: '2024-03-15' },
			{ when: '2024-04-01T09:05', due: '2024-04-01' }
		]);
	});

	it('slashes are read only where the column proves their order', () => {
		const proven = parseDelimited('d\n15/03/2024\n03/04/2024\n').rows;
		expect(proven).toEqual([{ d: '2024-03-15' }, { d: '2024-04-03' }]);
		const either = parseDelimited('d\n03/04/2024\n05/06/2024\n').rows;
		expect(either).toEqual([{ d: '03/04/2024' }, { d: '05/06/2024' }]);
	});

	it('dates with AM and PM read month first, a time alone on the 24-hour clock', () => {
		const { rows } = parseDelimited(
			'placed,shipped,at\n9/12/2022 10:52:43 AM,,10:52 a.m.\n12/31/2022 11:59:59 PM,1/2/2023 8:15 AM,1:05 PM\n1/1/0001 12:00:00 AM,,NULL\n'
		);
		expect(rows).toEqual([
			{ placed: '2022-09-12T10:52:43', at: '10:52' },
			{
				placed: '2022-12-31T23:59:59',
				shipped: '2023-01-02T08:15',
				at: '13:05'
			},
			{ placed: '0001-01-01T00:00:00' }
		]);
	});

	it('a column named as a version, or with a cell that is no date, stays text', () => {
		expect(parseDelimited('version\n1.2.2024\n3.4.2025\n').rows).toEqual([
			{ version: '1.2.2024' },
			{ version: '3.4.2025' }
		]);
		expect(parseDelimited('d\n15.03.2024\nsoon\n').rows).toEqual([
			{ d: '15.03.2024' },
			{ d: 'soon' }
		]);
	});

	it('a blank cell is missing, the rest still read', () => {
		expect(parseDelimited('d,n\n15.03.2024,1\n,2\n').rows).toEqual([
			{ d: '2024-03-15', n: 1 },
			{ n: 2 }
		]);
	});
});

describe('looksDelimited', () => {
	it('a header and rows of one width, at least two fields', () => {
		expect(looksDelimited('a,b\n1,2\n3,4')).toBe(true);
		expect(looksDelimited('a\tb\n1\t2')).toBe(true);
	});
	it('a quoted field longer than the sample it checks: a database export’s JSON column', () => {
		const json = JSON.stringify({ paths: 'x'.repeat(200_000) }).replaceAll(
			'"',
			'""'
		);
		expect(looksDelimited(`id,spec,at\n1,"${json}",2026-07-28\n`)).toBe(true);
	});
	it('not one column, not ragged rows, not YAML', () => {
		expect(looksDelimited('a\n1\n2')).toBe(false);
		expect(looksDelimited('a,b\n1,2,3\n4')).toBe(false);
		expect(looksDelimited('name: web, api\nport: 80, 443\n')).toBe(false);
		expect(looksDelimited('hello')).toBe(false);
	});
});
