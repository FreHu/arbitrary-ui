import { describe, expect, it } from 'vitest';
import {
	aggregate,
	aggregatesFor,
	columnKind,
	columnText,
	leftOutOf,
	toTsv,
	valuesNeeded,
	type Aggregate
} from './table';
import { cols, EN_UTC, labels, rowsOf } from './infer-testing';
import { columnKey } from './shape';
import { formatValue } from './values';

const kindFor = (key: string, value: unknown) =>
	columnKind(formatValue(key, value, undefined, EN_UTC).kind);

describe('aggregates by column kind', () => {
	it('measures get every total; dates earliest, median and latest; the rest only counts', () => {
		expect(kindFor('amount', 12.5)).toBe('measure');
		expect(kindFor('createdAt', '2026-03-01T10:00:00Z')).toBe('date');
		expect(kindFor('status', 'paid')).toBe('other');
		expect(kindFor('id', 100075)).toBe('other');
		expect(aggregatesFor('measure')).toContain('sum');
		expect(aggregatesFor('measure')).toContain('p99');
		expect(aggregatesFor('date')).toEqual([
			'count',
			'distinct',
			'min',
			'median',
			'max'
		]);
		expect(aggregatesFor('other')).toEqual(['count', 'distinct']);
	});
});

describe('how values spread', () => {
	// 1 to 20, and one cell that isn't a number.
	const rows = rowsOf([
		...Array.from({ length: 20 }, (_, i) => ({ ms: i + 1 })),
		{ ms: 'failed' }
	]);
	const of = (fn: Aggregate) => aggregate(rows, 'ms', fn, {});

	it('gives the median, the sample standard deviation, the range and the percentiles of the amounts', () => {
		// Each to one decimal more than the whole numbers have.
		expect(of('median')).toBe(10.5);
		// Sample (n − 1), as Excel's STDEV.S: √35 = 5.916… for 1 to 20.
		expect(of('stdev')).toBe(5.9);
		expect(of('range')).toBe(19);
		// PERCENTILE.INC: rank 0.9 × 19 = 17.1 from the bottom, between 18 and 19: 18.1.
		expect(of('p90')).toBe(18.1);
		// 19.05, to one decimal.
		expect(of('p95')).toBe(19.1);
		expect(leftOutOf(rows, 'ms', 'stdev', {})?.count).toBe(1);
	});

	it('gives no percentile with too few values for it, and says how many it needs', () => {
		expect(of('p99')).toBeUndefined();
		expect(valuesNeeded('p99')).toBe(100);
		expect(valuesNeeded('median')).toBeUndefined();
	});

	it('gives the median of dates as a date, a day alone as a day', () => {
		const days = rowsOf(
			['2026-01-01', '2026-01-03', '2026-01-10'].map((d) => ({ d }))
		);
		expect(aggregate(days, 'd', 'median', {})).toBe('2026-01-03');
		const moments = rowsOf(
			['2026-01-01T10:00:00Z', '2026-01-02T10:00:00Z'].map((d) => ({ d }))
		);
		expect(aggregate(moments, 'd', 'median', {})).toBe(
			'2026-01-01T22:00:00.000Z'
		);
	});

	it('reads money objects by their amount', () => {
		const money = rowsOf(
			[10, 20, 60].map((amount) => ({ price: { amount, currency: 'EUR' } }))
		);
		expect(aggregate(money, 'price', 'median', {})).toBe(20);
		expect(aggregate(money, 'price', 'range', {})).toBe(50);
		expect(aggregate(money, 'price', 'sum', {})).toBe(90);
		expect(aggregate(money, 'price', 'avg', {})).toBe(30);
		expect(aggregate(money, 'price', 'min', {})).toEqual({
			amount: 10,
			currency: 'EUR'
		});
		expect(aggregate(money, 'price', 'max', {})).toEqual({
			amount: 60,
			currency: 'EUR'
		});
	});

	it('adds money objects with their amounts as written, exactly', () => {
		const money = rowsOf(
			['0.1', '0.2'].map((amount) => ({
				price: { amount, currencyCode: 'EUR', __typename: 'MoneyV2' }
			}))
		);
		expect(aggregate(money, 'price', 'sum', {})).toBe(0.3);
	});

	it('totals integers past 2^53 and decimals together exactly', () => {
		const rows = rowsOf(
			[12345678901234567890n, 0.25, 0.5].map((amount) => ({ amount }))
		);
		expect(aggregate(rows, 'amount', 'sum', {})).toBe(
			'12345678901234567890.75'
		);
	});
});

describe('clipboard column', () => {
	it('one column, empty cells left out, joined as asked', () => {
		const rows = rowsOf([1001, null, 1003, ''].map((id) => ({ id })));
		expect(columnText(rows, columnKey('id'), '\n')).toBe('1001\n1003');
		expect(columnText(rows, columnKey('id'), ', ')).toBe('1001, 1003');
	});

	it('writes -0 as written, as the CSV and TSV copies do', () => {
		const rows = rowsOf([-0, 0].map((n) => ({ n })));
		expect(columnText(rows, columnKey('n'), ',')).toBe('-0,0');
	});
});

describe('clipboard rows', () => {
	it('tab-separated with a header; a value with tabs or line breaks stays one cell', () => {
		const rows = [
			{
				key: 1,
				cells: {
					name: 'Ann\tNovak',
					note: 'two\nlines',
					n: 3
				}
			}
		];
		expect(
			toTsv(cols('name', 'note', 'n'), labels('Name', 'Note', 'N'), rows)
		).toBe('Name\tNote\tN\nAnn Novak\ttwo lines\t3\n');
	});
});

describe('the lowest and highest version', () => {
	const highest = (values: string[]) => {
		const rows = values.map((v, key) => ({ key, cells: { v } }));
		return [aggregate(rows, 'v', 'max', {}), aggregate(rows, 'v', 'min', {})];
	};
	it('goes by semver, and versions stay out beside dates', () => {
		expect(highest(['1.9.0', '1.10.0', '1.2.0'])).toEqual(['1.10.0', '1.2.0']);
		expect(highest(['0.0.3', '2026-11-28', '2026-01-05'])).toEqual([
			'2026-11-28',
			'2026-01-05'
		]);
	});
});
