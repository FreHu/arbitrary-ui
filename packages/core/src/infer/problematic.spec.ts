import { describe, expect, it } from 'vitest';
import { parseJson, stringify } from './json';
import { detectShape } from './shape';
import { filterRows } from './search';
import { sortRows, toCsv } from './table';
import { asTable, cols, EN_UTC, keysOf, labels, rowsOf } from './infer-testing';
import { formatValue } from './values';

describe('big integers', () => {
	const v = parseJson(
		'{"id": 12345678901234567890, "n": 9007199254740993, "small": 42, "f": 1.5}'
	) as Record<string, unknown>;
	it('survive parse exactly', () => {
		expect(v.id).toBe(12345678901234567890n);
		expect(v.n).toBe(9007199254740993n);
		expect(v.small).toBe(42);
		expect(v.f).toBe(1.5);
	});
	it('round-trip through stringify without quotes', () => {
		expect(stringify(v)).toBe(
			'{"id":12345678901234567890,"n":9007199254740993,"small":42,"f":1.5}'
		);
	});
	it('format, sort, search and export', () => {
		expect(formatValue('id', 12345678901234567890n).text).toBe(
			'12345678901234567890'
		);
		expect(
			formatValue('views', 9007199254740993n, undefined, EN_UTC).text
		).toBe('9,007,199,254,740,993');
		const rows = rowsOf<{ n: unknown }>([
			{ n: 9007199254740993n },
			{ n: 5 },
			{ n: { nested: 1n } }
		]);
		expect(keysOf(sortRows(rows.slice(0, 2), 'n', 'asc', {}))).toEqual([1, 0]);
		// Found whole, as an amount is: its last digits are part of another number.
		expect(keysOf(filterRows(rows, ['n'], '9007199254740993'))).toEqual([0]);
		expect(keysOf(filterRows(rows, ['n'], '740993'))).toEqual([]);
		expect(toCsv(cols('n'), labels('N'), rows)).toContain('9007199254740993');
	});
});

describe('hostile keys and shapes', () => {
	it('__proto__ is an ordinary key', () => {
		const v = parseJson('[{"__proto__": 1, "a": 2}, {"__proto__": 3, "a": 4}]');
		const s = asTable(detectShape(v));
		expect(s.columns).toContain('__proto__');
		expect(s.rows[1].cells['__proto__']).toBe(3);
		expect(({} as Record<string, unknown>).a).toBeUndefined();
	});
	it('keyed table with __proto__ record', () => {
		const v = parseJson('{"__proto__": {"x":1}, "b": {"x":2}, "c": {"x":3}}');
		expect(keysOf(asTable(detectShape(v)).rows)).toEqual([
			'__proto__',
			'b',
			'c'
		]);
	});
	it('root primitives', () => {
		expect(detectShape(parseJson('"hello"')).kind).toBe('primitive');
		expect(detectShape(parseJson('null')).kind).toBe('primitive');
	});
	it('deep nesting parses', () => {
		const depth = 5000;
		const v = parseJson('['.repeat(depth) + ']'.repeat(depth));
		expect(detectShape(v).kind).toBe('list');
	});
	it('very wide objects are not tables', () => {
		const wide = Object.fromEntries(
			Array.from({ length: 5000 }, (_, i) => [`k${i}`, i])
		);
		expect(detectShape([wide, wide]).kind).toBe('list');
		expect(detectShape(wide).kind).toBe('object');
	});
	it('unicode keys and values', () => {
		const f = formatValue('状态', '✓ 完成');
		expect(f.text).toBe('✓ 完成');
		expect(
			filterRows([{ key: 0, cells: { naïve: 'Ünïcödé 😀' } }], ['naïve'], 'ünï')
				.length
		).toBe(1);
	});
});
