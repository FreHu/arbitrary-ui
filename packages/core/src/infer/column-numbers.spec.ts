/**
 * A column's numbers as a table counts and filters them: totals the way a person adding the
 * cells gets them, and amounts written as text (`"19.99"`) counted wherever the total counts them.
 */
import { amountIn } from './values/money';
import { describe, expect, it } from 'vitest';
import { matchesFilter } from './filters';
import type { Row } from './shape';
import { aggregate, numericRange, rangePosition } from './table';

const rows = (values: unknown[]): Row[] =>
	values.map((v, i) => ({ key: i, cells: { v } }));

describe('a column’s total', () => {
	it('adds the decimals as written', () => {
		const prices = Array.from({ length: 100_000 }, (_, i) =>
			Number(((i * 7919) % 100000) / 100)
		);
		expect(aggregate(rows(prices), 'v', 'sum', {})).toBe(49999500);
		expect(aggregate(rows([0.1, 0.2]), 'v', 'sum', {})).toBe(0.3);
	});

	it('keeps amounts too small for nine decimals', () => {
		expect(aggregate(rows([1e-10, 2e-10]), 'v', 'sum', {})).toBe(3e-10);
	});

	it('adds integers past 2^53 exactly, as min and max keep them', () => {
		const big = rows([12345678901234567890n, 10n, '5']);
		expect(aggregate(big, 'v', 'sum', {})).toBe(12345678901234567905n);
		expect(aggregate(big, 'v', 'max', {})).toBe(12345678901234567890n);
	});

	it('counts amounts written as text, as numbers are', () => {
		expect(aggregate(rows([1.5, '2.25', 'n/a']), 'v', 'sum', {})).toBe(3.75);
		expect(aggregate(rows([1, '3']), 'v', 'avg', {})).toBe(2);
	});
});

describe('the rest of the column sees what the total counts', () => {
	const mixed = rows([10, '20', 30, 'n/a']);

	it('its range and where a cell sits in it', () => {
		const range = numericRange(mixed, 'v', amountIn);
		expect(range).toEqual({ min: 10, max: 30 });
		expect(rangePosition('20', range, amountIn)).toBe(0.5);
	});

	it('its range is read once per rows, column and way of reading', () => {
		const given = rows([1, 5, 3]);
		let reads = 0;
		const read = (v: unknown) => {
			reads++;
			return typeof v === 'number' ? v : undefined;
		};
		expect(numericRange(given, 'v', read)).toEqual({ min: 1, max: 5 });
		expect(numericRange(given, 'v', read)).toEqual({ min: 1, max: 5 });
		expect(reads).toBe(3);
		expect(numericRange(rows([1, 5, 3]), 'v', read)).toEqual({
			min: 1,
			max: 5
		});
		expect(reads).toBe(6);
		expect(numericRange(given, 'w', read)).toBeUndefined();
		expect(numericRange(given, 'w', read)).toBeUndefined();
		expect(reads).toBe(9);
	});

	it('a range filter keeps an amount written as text', () => {
		const f = {
			kind: 'range' as const,
			min: 15,
			max: 25
		};
		expect(mixed.map((r) => matchesFilter(r.cells.v, f))).toEqual([
			false,
			true,
			false,
			false
		]);
	});
});
