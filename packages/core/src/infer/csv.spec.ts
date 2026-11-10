import { describe, expect, it } from 'vitest';
import { looksDelimited, parseDelimited } from './csv';

/** The byte-order mark spreadsheet exports start with. */
const BOM = String.fromCharCode(0xfeff);

describe('parseDelimited', () => {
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
	it('a column packing lists into cells reads as lists; prose with semicolons doesn’t', () => {
		const { rows } = parseDelimited(
			'id,tags,note\n'
				+ '1,gift;priority,"Call first; the bell is broken, use the side door"\n'
				+ '2,wholesale,"Leave at the desk; ask for Jana at reception, ground floor"\n'
				+ '3,,ok\n'
		);
		expect(rows.map((r) => r.tags)).toEqual([
			['gift', 'priority'],
			['wholesale'],
			undefined
		]);
		expect(typeof rows[0].note).toBe('string');
	});
	it('text keeps the spaces around it; a cell of spaces is missing; numbers lose theirs', () => {
		const { rows } = parseDelimited('name,n\n" Ann ", 1\nBob,2\n"  ",3\n');
		expect(rows).toEqual([
			{ name: ' Ann ', n: 1 },
			{ name: 'Bob', n: 2 },
			{ n: 3 }
		]);
	});
	it('a pipe only in prose packs no list, and one column’s list doesn’t make another’s', () => {
		const { rows } = parseDelimited(
			'tags,note,code\n'
				+ 'a|b,"Ask Jana | reception is on the ground floor, by the lifts",x;y\n'
				+ 'c,ok,z\n'
		);
		expect(rows[0]).toEqual({
			tags: ['a', 'b'],
			note: 'Ask Jana | reception is on the ground floor, by the lifts',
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
	});

	it('a __proto__ header is a field like any other', () => {
		const [row] = parseDelimited('__proto__,a\nx,1\n').rows;
		expect(Object.keys(row)).toEqual(['__proto__', 'a']);
		expect(row['__proto__']).toBe('x');
		expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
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
