import { describe, expect, it } from 'vitest';
import { steppedDay } from './date-field';

describe('steppedDay', () => {
	const ends = { min: '2026-01-05', max: '2026-03-20', today: '2026-11-30' };

	it('steps a day on from the day typed, across a month', () => {
		expect(steppedDay('ArrowUp', '2026-03-31', ends)).toBe('2026-04-01');
		expect(steppedDay('ArrowDown', '2026-03-01', ends)).toBe('2026-02-28');
	});

	it('starts an empty field at the column’s nearest end: Up the earliest, Down the latest', () => {
		expect(steppedDay('ArrowUp', undefined, ends)).toBe('2026-01-05');
		expect(steppedDay('ArrowDown', undefined, ends)).toBe('2026-03-20');
	});

	it('starts at today when the column gives no ends', () => {
		expect(steppedDay('ArrowUp', undefined, { today: '2026-11-30' })).toBe(
			'2026-11-30'
		);
	});

	it('leaves other keys alone', () => {
		expect(steppedDay('Enter', '2026-03-31', ends)).toBeUndefined();
	});
});
