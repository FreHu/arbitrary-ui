import { describe, expect, it } from 'vitest';
import {
	editNumbers,
	isNumberList,
	numbersTyped,
	writtenNumbers
} from './edit-numbers';

/** Writes `to`, typed, over the list at `a` of a JSON object. */
const put = (list: string, to: string) => {
	const typed = numbersTyped(to);
	if (typeof typed === 'string') return typed;
	const edit = editNumbers(`{"a": ${list}}`, ['a'], typed, 'json');
	return edit.text?.slice('{"a": '.length, -1) ?? edit.refused;
};

describe('a list of numbers changed whole', () => {
	it.each([
		['changed', '[1, 2, 3]', '1, 5, 3', '[1, 5, 3]'],
		['added at the end', '[1, 2]', '1, 2, 3, 4', '[1, 2, 3, 4]'],
		['added in front', '[1,2]', '0, 1, 2', '[0,1,2]'],
		['added inside', '[ 1, 3 ]', '1, 2, 3', '[ 1, 2, 3 ]'],
		['added to a list of one', '[1]', '1, 2', '[1, 2]'],
		['taken out', '[1, 2, 3]', '1, 3', '[1, 3]'],
		['taken out at both ends', '[1, 2, 3]', '2', '[2]'],
		['moved', '[1,2,3]', '3, 1, 2', '[3,1,2]'],
		['kept in their spelling', '[1.50, 2e3]', '1.50, 2e3, 7', '[1.50, 2e3, 7]'],
		['nothing changed', '[ 1,2 , 3 ]', '1, 2, 3', '[ 1,2 , 3 ]'],
		[
			'on lines of their own',
			'[\n  1,\n  2\n]',
			'1, 2, 3',
			'[\n  1,\n  2,\n  3\n]'
		],
		['a line taken out', '[\n  1,\n  2,\n  3\n]', '1, 3', '[\n  1,\n  3\n]'],
		['alone on its line', '[\n  1\n]', '1, 2', '[\n  1,\n  2\n]'],
		[
			'beside a comment',
			'[\n  1, // width\n  2 // height\n]',
			'5, 2',
			'[\n  5, // width\n  2 // height\n]'
		],
		['typed in brackets', '[1, 2]', '[3, 4]', '[3, 4]']
	])('%s', (_, list, to, now) => expect(put(list, to)).toBe(now));

	it.each([
		['', 'empty'],
		[' [ ] ', 'empty'],
		['1, two', 'other'],
		['1 2', 'other'],
		['1,', 'other'],
		['1;2', 'other'],
		['01', 'other'],
		['.5', 'other'],
		['null', 'other']
	])('refuses %j', (to, why) => expect(put('[1, 2]', to)).toBe(why));

	it('is found in a list of lists and in a markdown file’s block', () => {
		const rows = '[[1, 2], [3, 4]]';
		expect(writtenNumbers(rows, [1], 'json')).toBe('3, 4');
		expect(editNumbers(rows, [1], ['3'], 'json').text).toBe('[[1, 2], [3]]');
		const md = 'Text.\r\n\r\n```json\r\n[1,2]\r\n```\r\n';
		const at = ['blocks', 1, 'value'];
		expect(writtenNumbers(md, at, 'markdown')).toBe('1, 2');
		expect(editNumbers(md, at, ['1', '9', '2'], 'markdown').text).toBe(
			md.replace('1,2', '1,9,2')
		);
	});

	it('is none where the text holds something else', () => {
		for (const other of ['[1, "a"]', '[]', '7', '{"b": 1}', '"1, 2"'])
			expect(writtenNumbers(other, [], 'json')).toBeUndefined();
		expect(writtenNumbers('a: [1, 2]', ['a'], 'yaml')).toBeUndefined();
		expect(isNumberList([1, 2n])).toBe(true);
		expect(isNumberList([])).toBe(false);
		expect(isNumberList([1, '2'])).toBe(false);
	});
});

it('a list of numbers in a JSON lines record is changed whole', () => {
	const text = '{"id":1,"n":[1, 2.50]}\r\n{"id":2,"n":[3,4]}\r\n';
	expect(writtenNumbers(text, [0, 'n'], 'ndjson')).toBe('1, 2.50');
	expect(editNumbers(text, [1, 'n'], ['3', '4', '5'], 'ndjson').text).toBe(
		text.replace('[3,4]', '[3,4,5]')
	);
	expect(editNumbers(text, [1, 'id'], ['3'], 'ndjson').refused).toBe('place');
});
