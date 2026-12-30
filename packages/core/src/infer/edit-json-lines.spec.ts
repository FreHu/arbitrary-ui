import { describe, expect, it } from 'vitest';
import { editValue, writtenValue, type TextEdit } from './edit';
import { addItem, deleteItem } from './edit-items';
import { locate, pathAt, valueRange } from './locate';
import { keysAround, rowAround } from './row-around';
import { parseResponse } from './wire';

/** Gives the text an edit leaves, or why it was refused. */
const result = (e: TextEdit) => e.text ?? e.refused;

const set = (text: string, path: (string | number)[], to: string) =>
	result(editValue(text, path, to, 'ndjson', 'a.ndjson'));

/** Lines in several spellings: Windows line ends, a blank line, numbers with zeros at their end, a list and an object. */
const LINES = [
	'{"id": 1, "city": "Oslo", "zip": "0150", "amount": 1.50}',
	'',
	'  { "id":2,"city":null,"zip":null,"in":[{"qty":1}, {"qty":2}],"to":{"no":7} } ',
	'{"id":3}',
	''
].join('\r\n');

describe('editValue in JSON lines', () => {
	it('changes the one value, every other character as it was', () => {
		const edit = editValue(LINES, [0, 'city'], 'Os"lo', 'ndjson', 'a.ndjson');
		expect(edit.text).toBe(LINES.replace('Oslo', 'Os\\"lo'));
		expect(edit.was).toBe('Oslo');
		expect(edit.text?.slice(edit.range?.start, edit.range?.end)).toBe(
			'Os\\"lo'
		);
		expect(set(LINES, [0, 'amount'], '2.70')).toBe(
			LINES.replace('1.50', '2.70')
		);
		expect(set(LINES, [1, 'id'], '20')).toBe(LINES.replace(':2,', ':20,'));
	});

	it('changes a value inside a record’s list or object', () => {
		expect(set(LINES, [1, 'in', 1, 'qty'], '9')).toBe(
			LINES.replace('{"qty":2}', '{"qty":9}')
		);
		expect(set(LINES, [1, 'to', 'no'], '8')).toBe(
			LINES.replace('"no":7', '"no":8')
		);
	});

	it('goes by the other records on whether digits are text', () => {
		expect(set(LINES, [1, 'zip'], '0151')).toBe(
			LINES.replace('"zip":null', '"zip":"0151"')
		);
		expect(set(LINES, [1, 'zip'], '1510')).toBe(
			LINES.replace('"zip":null', '"zip":"1510"')
		);
	});

	it('adds a field a record leaves out where the others have it, on its line', () => {
		expect(set(LINES, [2, 'zip'], '1510')).toBe(
			LINES.replace('{"id":3}', '{"id":3,"zip":"1510"}')
		);
		expect(set('{"b":1}\n{"a":1,"b":2}\n', [0, 'a'], '5')).toBe(
			'{"a":5,"b":1}\n{"a":1,"b":2}\n'
		);
		expect(set('{}\n{"a":1}\n', [0, 'a'], '5')).toBe('{ "a": 5 }\n{"a":1}\n');
	});

	it('writes a line break as an escape: the record stays on its line', () => {
		expect(set(LINES, [0, 'city'], 'a\nb')).toBe(
			LINES.replace('Oslo', 'a\\nb')
		);
	});

	it('changes the last value of a key written twice, the one that shows', () => {
		expect(set('{"a":1,"a":2}\n{"a":3}\n', [0, 'a'], '9')).toBe(
			'{"a":1,"a":9}\n{"a":3}\n'
		);
	});

	const BROKEN =
		'{"id":1,"message":"up"}\nnot JSON\n[1]\n{"id":2,"message":"on"}\n{"id":3}\n{"id":4}\n{"id":5}\n{"id":6,"mess';
	it('refuses lines that aren’t whole objects, and changes those beside them', () => {
		expect(parseResponse(BROKEN, 'a.ndjson').log).toBe('json');
		for (const row of [1, 2, 7])
			for (const key of ['message', 'id', 0])
				expect(set(BROKEN, [row, key], 'x'), `${row} ${key}`).toBe('place');
		expect(set(BROKEN, [3, 'message'], 'off')).toBe(
			BROKEN.replace('"on"', '"off"')
		);
		expect(writtenValue(BROKEN, [1, 'message'], 'ndjson')).toBeUndefined();
	});

	it('refuses a line with a comma too many, which shows as its text', () => {
		const text = '{"message":"a"}\n{"message":"b",}\n{"message":"c"}\nstray\n';
		expect(set(text, [1, 'message'], 'x')).toBe('place');
	});

	it.each([
		['a guard before the records', ')]}\'\n{"a":1}\n{"a":2}\n'],
		['records in HTTP chunks', '8\r\n{"a":1}\n\r\n8\r\n{"a":2}\n\r\n0\r\n\r\n'],
		['a record over two lines ended by \\r', '{"a":\r1}\n{"a":2}\n']
	])('refuses %s: rows and lines count differently', (_, text) => {
		const { value } = parseResponse(text, 'a.ndjson');
		expect(value).toEqual([{ a: 1 }, { a: 2 }]);
		for (const row of [0, 1]) {
			expect(set(text, [row, 'a'], '9')).toBe('place');
			expect(writtenValue(text, [row, 'a'], 'ndjson')).toBeUndefined();
		}
	});

	it('refuses a record whole, and adding or deleting one', () => {
		expect(set(LINES, [0], 'x')).toBe('place');
		expect(writtenValue(LINES, [0], 'ndjson')).toBeUndefined();
		expect(result(addItem(LINES, [], 'id', '4', 'ndjson'))).toBe('format');
		expect(result(deleteItem(LINES, [0], 'ndjson'))).toBe('format');
	});

	it('refuses lines of lists, which read as JSON', () => {
		const text = '[[1],[2]]\n[[3],[4]]\n';
		for (const path of [
			[1, 0, 0],
			[1, 0],
			[0, 0]
		])
			expect(result(editValue(text, path, '9', 'json', 'a.ndjson'))).toBe(
				'place'
			);
	});

	it('refuses other logs', () => {
		const text = 'level=info msg=a\nlevel=info msg=b\n';
		expect(result(editValue(text, [0, 'msg'], 'x', 'log', 'a.log'))).toBe(
			'format'
		);
	});
});

describe('places in JSON lines', () => {
	const at = (path: (string | number)[]) => {
		const r = locate(LINES, path, 'ndjson');
		return r && LINES.slice(r.start, r.end);
	};
	const offset = (s: string) => LINES.indexOf(s) + 1;

	it('finds a record, a field in it, and the value alone', () => {
		expect(at([2])).toBe('{"id":3}');
		expect(at([0, 'zip'])).toBe('"zip": "0150"');
		expect(at([2, 'computed'])).toBe('{"id":3}');
		const r = valueRange(LINES, [0, 'zip'], 'ndjson')!;
		expect(LINES.slice(r.start, r.end)).toBe('0150');
	});

	it('gives the path at an offset, its record’s number first', () => {
		expect(pathAt(LINES, offset('Oslo'), 'ndjson')).toEqual([0, 'city']);
		expect(pathAt(LINES, offset('2}'), 'ndjson')).toEqual([1, 'in', 1, 'qty']);
		expect(pathAt(LINES, LINES.indexOf('"id":3'), 'ndjson')[0]).toBe(2);
	});

	it('tells the fields of one record apart, and gives its line as its row', () => {
		const range = (s: string) => ({
			start: LINES.indexOf(s),
			end: LINES.indexOf(s) + s.length
		});
		const keys = (s: string) => keysAround(LINES, range(s), 'ndjson');
		expect(keys('Oslo')).not.toBe(keys('0150'));
		const row = rowAround(LINES, range('Oslo'), 'ndjson');
		expect(LINES.slice(row.start, row.end)).toBe(LINES.split('\r\n')[0]);
	});

	it('finds a broken line whole', () => {
		const text = '{"a":1}\n{"a":2}\n{"a":3,"b';
		const r = locate(text, [2, 'message'], 'ndjson')!;
		expect(text.slice(r.start, r.end)).toBe('{"a":3,"b');
		expect(pathAt(text, text.length - 1, 'ndjson')).toEqual([2]);
	});
});
