import { describe, expect, it } from 'vitest';
import { parseResponse } from './wire';

describe('repeated keys', () => {
	it('JSON keeps the last value and says which key repeats', () => {
		const r = parseResponse('{"a": 1, "b": 2, "a": 3}');
		expect(r.value).toEqual({ a: 3, b: 2 });
		expect(r.duplicates).toEqual([
			{
				path: [],
				key: 'a',
				count: 2
			}
		]);
	});
	it('none: no field', () => {
		expect(parseResponse('{"a": 1, "b": {"a": 2}}')).toEqual({
			value: { a: 1, b: { a: 2 } }
		});
		expect(parseResponse('a: 1\nb:\n  a: 2\n')).not.toHaveProperty(
			'duplicates'
		);
	});
	it('JSONC, comments and trailing commas around them', () => {
		const r = parseResponse(
			'{\n  // the port\n  "port": 80, /* "port": 1 */\n  "port": 8080,\n}'
		);
		expect(r.value).toEqual({ port: 8080 });
		expect(r.duplicates).toEqual([
			{
				path: [],
				key: 'port',
				count: 2
			}
		]);
	});
	it('comments that only look like keys are none', () => {
		expect(
			parseResponse('{\n  "a": 1, // "a": 2\n  "b": "x" /* "b": */\n}')
		).not.toHaveProperty('duplicates');
	});
	it('in nested objects and in a list of objects, by their paths', () => {
		const r = parseResponse(
			'{"user": {"name": "A", "name": "B"}, "orders": [{"id": 1}, {"id": 2, "id": 3}]}'
		);
		expect(r.value).toEqual({
			user: { name: 'B' },
			orders: [{ id: 1 }, { id: 3 }]
		});
		expect(r.duplicates).toEqual([
			{
				path: ['user'],
				key: 'name',
				count: 2
			},
			{
				path: ['orders', 1],
				key: 'id',
				count: 2
			}
		]);
	});
	it('a key three times is one entry, counted', () => {
		const r = parseResponse('{"a": 1, "a": 2, "b": 0, "a": 3}');
		expect(r.value).toEqual({ a: 3, b: 0 });
		expect(r.duplicates).toEqual([
			{
				path: [],
				key: 'a',
				count: 3
			}
		]);
	});
	it('escaped quotes and colons in strings are no keys', () => {
		expect(
			parseResponse('{"a": "say \\"b\\": c", "t": "12:30", "e": "x\\\\"}')
		).not.toHaveProperty('duplicates');
		expect(
			parseResponse('{"a": "say \\"b\\": c", "a": "x\\\\"}').duplicates
		).toEqual([
			{
				path: [],
				key: 'a',
				count: 2
			}
		]);
	});
	it('a key written with an escape is the same key', () => {
		expect(parseResponse('{"a": 1, "\\u0061": 2}').duplicates).toEqual([
			{
				path: [],
				key: 'a',
				count: 2
			}
		]);
	});
	it('one value per line: paths start at the line', () => {
		const r = parseResponse(
			'{"level": 30, "msg": "a", "msg": "b"}\n{"level": 30}'
		);
		expect(r.log).toBe('json');
		expect(r.duplicates).toEqual([
			{
				path: [0],
				key: 'msg',
				count: 2
			}
		]);
	});
	it('a guarded body', () => {
		const r = parseResponse(`)]}'\n{"a": 1, "a": 2}`);
		expect(r.value).toEqual({ a: 2 });
		expect(r.duplicates).toEqual([
			{
				path: [],
				key: 'a',
				count: 2
			}
		]);
	});
	it('YAML keeps the last value, as JSON does, instead of failing', () => {
		const r = parseResponse('a: 1\nb:\n  c: 1\n  c: 2\na: 3\n', 'a.yaml');
		expect(r.value).toEqual({ a: 3, b: { c: 2 } });
		expect(r.yaml).toBe(true);
		expect(r.duplicates).toEqual([
			{
				path: [],
				key: 'a',
				count: 2
			},
			{
				path: ['b'],
				key: 'c',
				count: 2
			}
		]);
	});
	it('YAML: in lists, three times, numbers as keys', () => {
		const r = parseResponse(
			'- id: 1\n  id: 2\n  id: 3\n- 1: a\n  1: b\n',
			'a.yaml'
		);
		expect(r.value).toEqual([{ id: 3 }, { 1: 'b' }]);
		expect(r.duplicates).toEqual([
			{
				path: [0],
				key: 'id',
				count: 3
			},
			{
				path: [1],
				key: '1',
				count: 2
			}
		]);
	});
	it('YAML of several documents: paths start at the document', () => {
		const r = parseResponse('kind: A\n---\nkind: B\nkind: C\n', 'a.yaml');
		expect(r.value).toEqual([{ kind: 'A' }, { kind: 'C' }]);
		expect(r.duplicates).toEqual([
			{
				path: [1],
				key: 'kind',
				count: 2
			}
		]);
	});
});
