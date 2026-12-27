import { describe, expect, it } from 'vitest';
import { fileWarnings, toldBy } from '../../input/file-warnings';
import { parseResponse } from '../wire';

const HEADER = 'id,name,amount';
const good = (i: number) => `${i},row ${i},${i}.5`;
const bad = (i: number, separator = ';') => good(i).replaceAll(',', separator);

/** Writes a file of lines, each named by its place under the header, `lines` replacing some. */
const csv = (n: number, lines: Record<number, string>, header = HEADER) =>
	[header, ...Array.from({ length: n }, (_, i) => lines[i] ?? good(i))].join(
		'\n'
	);
/** Writes `goods` rows as the header is, then `bads` with another separator. */
const switched = (goods: number, bads: number, separator?: string) =>
	[
		HEADER,
		...Array.from({ length: goods }, (_, i) => good(i)),
		...Array.from({ length: bads }, (_, i) => bad(goods + i, separator))
	].join('\n');
const problems = (text: string) => parseResponse(text, 'data.csv').csvProblems;

describe('rows written with another separator', () => {
	it.each([
		[4, 3],
		[100, 100],
		[499, 501],
		[100, 900],
		[5000, 1],
		[60_000, 40_000]
	])('are named after %i rows that read well, %i of them', (goods, bads) => {
		expect(problems(switched(goods, bads))).toEqual({
			otherSeparators: [
				{ separator: 'semicolon', row: goods, line: goods + 2, rows: bads }
			]
		});
	});

	it.each([
		['\t', 'tab'],
		['|', 'bar'],
		[';', 'semicolon']
	])('are told by their separator: %j', (separator, name) => {
		expect(problems(switched(20, 5, separator))?.otherSeparators).toEqual([
			{ separator: name, row: 20, line: 22, rows: 5 }
		]);
	});

	it('are told in a file of semicolons that goes on with commas', () => {
		const text = switched(20, 5)
			.split('\n')
			.map((l) => l.replace(/[,;]/g, (c) => (c === ',' ? ';' : ',')))
			.join('\n');
		expect(problems(text)?.otherSeparators).toEqual([
			{ separator: 'comma', row: 20, line: 22, rows: 5 }
		]);
	});

	it('stay as written, and say so in the page’s words', () => {
		const read = parseResponse(switched(500, 500), 'data.csv');
		expect((read.value as { id: unknown }[])[600]).toEqual({
			id: '600;row 600;600.5'
		});
		expect(fileWarnings('data.csv', toldBy(read, {}))).toEqual([
			'data.csv: 500 rows are written with another separator than the header. Their values stay together in the first column, so totals leave them out. They start at: line 502 (semicolons)'
		]);
	});

	it('count one by one, and once more for a second separator', () => {
		const text = csv(20, { 5: bad(5), 9: bad(9), 12: bad(12, '|') });
		expect(problems(text)?.otherSeparators).toEqual([
			{ separator: 'semicolon', row: 5, line: 7, rows: 2 },
			{ separator: 'bar', row: 12, line: 14, rows: 1 }
		]);
	});

	it('are named once, not as stray quotes or long rows too', () => {
		expect(problems(csv(20, { 7: '"7";"Ann";"7.5"' }))).toEqual({
			otherSeparators: [{ separator: 'semicolon', row: 7, line: 9, rows: 1 }]
		});
		expect(problems(csv(20, { 7: '7;a, b, c, d;7,5' }))).toEqual({
			otherSeparators: [{ separator: 'semicolon', row: 7, line: 9, rows: 1 }]
		});
	});

	it('are found with commas as decimals, and with the header written again', () => {
		expect(
			problems(csv(20, { 7: 'id;name;amount', 8: '8;Ann;8,5', 9: '9;Bob;9,5' }))
				?.otherSeparators
		).toEqual([{ separator: 'semicolon', row: 7, line: 9, rows: 3 }]);
	});

	it('are found in a table of words where three follow one another', () => {
		const words = (lines: Record<number, string>) =>
			problems(
				[
					'name,city,color',
					...Array.from({ length: 20 }, (_, i) => lines[i] ?? 'Ann,Brno,blue')
				].join('\n')
			);
		const line = 'Eve;Praha;red';
		expect(words({ 5: line, 6: line, 7: line })?.otherSeparators).toEqual([
			{ separator: 'semicolon', row: 5, line: 7, rows: 3 }
		]);
		expect(words({ 5: line })).toBeUndefined();
	});

	it('are not named above a file shown as its cells for them', () => {
		expect(problems(switched(3, 3))).toEqual({
			asCells: { header: 3, row: 4, line: 5 }
		});
	});
});

describe('rows that are merely short', () => {
	it.each([
		['last fields left off', '5,Ann'],
		['one field', '5'],
		['a note with semicolons', 'Call Ann; then Bob; then Cid'],
		['a note without spaces', 'call;write;visit'],
		['an address in quotes', '"5;Main St;9"'],
		['a list in the first field', '1;2;3;4;5'],
		['a list after the first field', '5,a;b;c']
	])('get no warning: %s', (_, line) => {
		expect(problems(csv(20, { 5: line }))).toBeUndefined();
	});

	it('get none for an address under semicolons, or a decimal comma', () => {
		const addresses = [
			'address;city;zip',
			'Hlavná 1;Košice;04001',
			'Dlhá 5;Žilina;01001',
			'12 Main St, Springfield, 62701',
			'Nová 7;Brno;60200'
		].join('\n');
		expect(problems(addresses)).toBeUndefined();
		const points = ['x;y'];
		for (let i = 0; i < 40; i++)
			points.push(i > 20 && i < 30 ? `${i},5` : `${i},5;${i}`);
		expect(problems(points.join('\n'))).toBeUndefined();
	});

	it('get none where the first column holds lists', () => {
		const lines = ['tags,count,note'];
		for (let i = 0; i < 30; i++)
			lines.push(i < 20 || i % 3 ? `a;${i};b,${i},x` : `a;${i};b`);
		expect(problems(lines.join('\n'))).toBeUndefined();
	});
});
