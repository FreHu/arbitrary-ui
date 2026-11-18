import { describe, expect, it } from 'vitest';
import { axis, correlation } from './scatter';

describe('correlation', () => {
	it('is 1, -1 or near 0 as values rise together, oppose, or don’t relate', () => {
		expect(correlation([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
		expect(correlation([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1);
		expect(
			Math.abs(correlation([1, 2, 3, 4, 5, 6], [3, 1, 4, 1, 3, 2])!)
		).toBeLessThan(0.3);
	});
	it('says nothing for too few pairs or values that don’t vary', () => {
		expect(correlation([1, 2], [1, 2])).toBeUndefined();
		expect(correlation([1, 2, 3], [5, 5, 5])).toBeUndefined();
	});
});

describe('axis', () => {
	it('round ends just outside the values, round steps between', () => {
		expect(axis(3, 97)).toEqual({
			min: 0,
			max: 100,
			ticks: [0, 20, 40, 60, 80, 100],
			digits: 0
		});
		expect(axis(0.12, 0.31).ticks).toEqual([0.1, 0.15, 0.2, 0.25, 0.3, 0.35]);
	});
	it('a single value still gets an axis around it', () => {
		const a = axis(5, 5);
		expect(a.min).toBeLessThan(5);
		expect(a.max).toBeGreaterThan(5);
	});
});
