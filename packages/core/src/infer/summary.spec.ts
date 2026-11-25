import { describe, expect, it } from 'vitest';
import { summarize, valuesFor } from './summary';

describe('summarize', () => {
	it('gives the sample standard deviation and quartiles Excel gives', () => {
		// STDEV.S = √(32/7), STDEV.P would be 2; QUARTILE.INC 1 and 3 are 4 and 5.5.
		const s = summarize([2, 4, 4, 4, 5, 5, 7, 9])!;
		expect(s.mean).toBe(5);
		expect(s.stdev).toBeCloseTo(Math.sqrt(32 / 7), 12);
		expect([s.min, s.q1, s.median, s.q3, s.max]).toEqual([2, 4, 4.5, 5.5, 9]);
	});

	it('adds without drifting, and keeps precision far from zero', () => {
		expect(summarize([0.1, 0.2, 0.3])!.sum).toBe(0.6);
		expect(summarize([1e9 + 1, 1e9 + 2, 1e9 + 3])!.stdev).toBe(1);
	});

	it('gives a percentile only once there are enough values for it', () => {
		expect([90, 95, 99].map(valuesFor)).toEqual([10, 20, 100]);
		expect(summarize([1, 2, 3, 4, 5, 6, 7, 8, 9])!.percentiles).toEqual({});
		expect(
			Object.keys(summarize([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])!.percentiles)
		).toEqual(['90']);
		const hundred = summarize(Array.from({ length: 100 }, (_, i) => i + 1))!;
		expect(hundred.percentiles[90]).toBeCloseTo(90.1, 10);
		expect(hundred.percentiles[95]).toBeCloseTo(95.05, 10);
		expect(hundred.percentiles[99]).toBeCloseTo(99.01, 10);
	});

	it('counts empty cells and cells that hold something else apart', () => {
		const s = summarize([1, null, '', 'x', '2.5', undefined, NaN])!;
		expect([s.count, s.empty, s.other]).toEqual([2, 3, 2]);
		expect(s.sum).toBe(3.5);
	});

	it('shows one decimal more than the values are written with, within a cap', () => {
		expect(summarize([1, 2])!.decimals).toBe(1);
		expect(summarize([1.5, 2.25])!.decimals).toBe(3);
		expect(summarize([1.25e-7])!.decimals).toBe(10);
		expect(summarize([0.1 + 0.2])!.decimals).toBe(10);
	});

	it('needs two values for a standard deviation, and one for anything', () => {
		expect(summarize([5])!.stdev).toBeUndefined();
		expect(summarize([null, 'x'])).toBeUndefined();
	});

	it('reads cells the way it is told, such as dates as their time', () => {
		const s = summarize(['2026-01-01', '2026-01-03'], (v) =>
			Date.parse(v as string)
		)!;
		expect(new Date(s.median).toISOString()).toBe('2026-01-02T00:00:00.000Z');
	});
});
