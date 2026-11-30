import { describe, expect, it } from 'vitest';
import { nearestAt, slotAt } from './clamp';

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

describe('nearestAt: the point nearest a position', () => {
	it.each([
		[0, 0],
		[24, 0],
		[26, 1],
		[100, 2],
		[-10, 0],
		[900, 2]
	])('puts %i px of 100 at point %i of three', (offset, point) => {
		expect(nearestAt(offset, 100, 3)).toBe(point);
	});

	it('picks the only point of one', () => {
		expect(nearestAt(40, 100, 1)).toBe(0);
	});
});
