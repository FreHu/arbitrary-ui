import { describe, expect, it } from 'vitest';
import { spread } from './spread';

describe('spread', () => {
	it('quartiles, whiskers to the last value inside the fences, outliers beyond', () => {
		const s = spread([1, 2, 3, 4, 5, 6, 7, 8, 100])!;
		expect([s.min, s.q1, s.median, s.q3, s.max]).toEqual([1, 3, 5, 7, 100]);
		expect([s.low, s.high]).toEqual([1, 8]);
		expect(s.outliers).toEqual([100]);
		expect(s.count).toBe(9);
	});
	it('interpolates between ranks, skips what isn’t a number, and needs one', () => {
		expect(spread([1, 2, 3, 4])!.median).toBe(2.5);
		expect(spread([NaN, 4, Infinity])!.count).toBe(1);
		expect(spread([NaN])).toBeUndefined();
	});
});
