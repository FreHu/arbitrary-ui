import { describe, expect, it } from 'vitest';
import { compactJson } from './json';
import { detectShape, isPositional } from './shape';

const gmail = [
	null,
	null,
	[
		'0000001792195129163',
		[
			[20, [88147817, [1, 2]]],
			[16, [88147817, [3, 4]]]
		]
	]
];

describe('positional arrays', () => {
	it('protobuf-style arrays show as JSON text, marked as having no field names', () => {
		expect(detectShape(gmail)).toEqual({ kind: 'json', positional: true });
	});
	it('grids, header-row tables and plain lists are not positional', () => {
		expect(
			isPositional([
				[1, 2],
				[3, 4]
			])
		).toBe(false);
		expect(
			isPositional([
				['name', 'age'],
				['Ann', 3]
			])
		).toBe(false);
		expect(isPositional([1, 2, 3])).toBe(false);
	});
	it('anything holding an object is not positional', () => {
		expect(isPositional([null, [{ id: 1 }], 2])).toBe(false);
	});
});

describe('tuples', () => {
	it('a list of short number lists wraps inline at any length; a mixed one does not', () => {
		expect(
			detectShape([
				[320, 50],
				[300, 250]
			])
		).toEqual({ kind: 'tuples' });
		expect(detectShape([[320, 50], ['a']]).kind).not.toBe('tuples');
		expect(detectShape(Array.from({ length: 3000 }, () => [1, 2])).kind).toBe(
			'tuples'
		);
	});
});

describe('grids', () => {
	it('rows of three or more values, all one length, are a table with numbered columns', () => {
		const s = detectShape([
			[1, 258, 290, 1, 0, 53],
			[2, 390, 219, 46, 1, 54]
		]);
		expect(s.kind).toBe('table');
		if (s.kind !== 'table') return;
		expect(s.columns).toEqual(['0', '1', '2', '3', '4', '5']);
		expect(s.rows[1]).toEqual({
			key: 1,
			cells: {
				0: 2,
				1: 390,
				2: 219,
				3: 46,
				4: 1,
				5: 54
			}
		});
	});
	it('ragged rows, nested values or a header row are not a grid', () => {
		expect(
			detectShape([
				[1, 2, 3],
				[4, 5]
			]).kind
		).not.toBe('table');
		expect(
			detectShape([
				[1, 2, [3]],
				[4, 5, [6]]
			]).kind
		).not.toBe('table');
		const headed = detectShape([
			['x', 'y', 'z'],
			[1, 2, 3]
		]);
		expect(headed.kind === 'table' && headed.columns).toEqual(['x', 'y', 'z']);
	});
});

describe('compactJson', () => {
	it('keeps what fits on one line, breaks the rest one item per line', () => {
		expect(compactJson([1, [2, 3]])).toBe('[1,[2,3]]');
		expect(compactJson({ a: [1, 2], b: 'x'.repeat(10) }, 16)).toBe(
			['{', '  "a": [1,2],', `  "b": "${'x'.repeat(10)}"`, '}'].join('\n')
		);
	});
	it('survives nesting a thousand deep', () => {
		const deep = JSON.parse(`${'['.repeat(1000)}1${']'.repeat(1000)}`);
		expect(compactJson(deep)).toContain('1');
	});
	it('keeps exact big integers', () => {
		expect(compactJson([12345678901234567890n])).toBe('[12345678901234567890]');
	});
});
