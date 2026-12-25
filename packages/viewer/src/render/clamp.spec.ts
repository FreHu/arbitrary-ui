import { describe, expect, it } from 'vitest';
import { nearestTo, slotAt } from './clamp';

describe('slotAt: the slot a position falls in', () => {
	it.each([
		[0, 0],
		[19, 0],
		[20, 1],
		[59, 2],
		[-30, 0],
		[500, 2]
	])('puts %i px in slot %i of three 20 px slots', (offset, slot) => {
		expect(slotAt(offset, 20, 3)).toBe(slot);
	});
});

describe('nearestTo: the place nearest a position', () => {
	it.each([
		[0, 0],
		[4, 0],
		[6, 1],
		[54, 1],
		[56, 2],
		[-10, 0],
		[900, 2]
	])('takes %i to place %i of 0, 10 and 100', (at, place) => {
		expect(nearestTo(at, [0, 10, 100])).toBe(place);
	});

	it('picks the only place of one', () => {
		expect(nearestTo(40, [50])).toBe(0);
	});
});
