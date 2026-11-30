import { describe, expect, it } from 'vitest';
import { tickLabel, timeTicks } from './time-axis';

describe('timeTicks', () => {
	it('takes the first round step that leaves 64 px between labels', () => {
		// 17 s over 420 px: 1 s is 24 px, 2 s 49 px, 5 s 124 px.
		expect(timeTicks(17, 420)).toEqual([0, 5, 10, 15]);
	});

	it('shows every second when the width allows, up to the last that leaves its label room', () => {
		expect(timeTicks(17, 1400)).toEqual(
			Array.from({ length: 17 }, (_, s) => s)
		);
	});

	it('has no ticks before the width is known', () => {
		expect(timeTicks(17, 0)).toEqual([]);
	});

	it('steps by the whole length when no round step fits', () => {
		expect(timeTicks(10000, 100)).toEqual([0]);
	});

	it('rounds fractional steps to tenths', () => {
		expect(timeTicks(1, 700)).toEqual(
			Array.from({ length: 10 }, (_, i) => i / 10)
		);
	});
});

describe('tickLabel', () => {
	it('writes seconds under a minute and a clock from there', () => {
		expect(tickLabel(17, 2.5)).toBe('2.5 s');
		expect(tickLabel(17, 5)).toBe('5 s');
		expect(tickLabel(120, 90)).toBe('1:30');
	});
});
