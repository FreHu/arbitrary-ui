import { describe, expect, it } from 'vitest';
import { addDays, dateOrder, readTypedDay, typedDay } from './typed-date';

describe('typed dates', () => {
	it('knows each locale’s order', () => {
		expect(dateOrder('sk-SK')).toEqual(['day', 'month', 'year']);
		expect(dateOrder('en-US')).toEqual(['month', 'day', 'year']);
		expect(dateOrder('ja-JP')).toEqual(['year', 'month', 'day']);
	});

	it('reads the locale’s order with any separator', () => {
		for (const text of [
			'25.11.2026',
			'25. 11. 2026',
			'25/11/2026',
			'25-11-2026',
			'25 11 2026'
		])
			expect(readTypedDay(text, 'sk-SK', 2026)).toBe('2026-11-25');
		expect(readTypedDay('11/25/2026', 'en-US', 2026)).toBe('2026-11-25');
		// The same text, the other order: 25 is no month.
		expect(readTypedDay('11/25/2026', 'sk-SK', 2026)).toBeUndefined();
	});

	it('takes this year when none is typed, and two digits as this century', () => {
		expect(readTypedDay('3.4.', 'sk-SK', 2026)).toBe('2026-04-03');
		expect(readTypedDay('3.4.27', 'sk-SK', 2026)).toBe('2027-04-03');
		expect(readTypedDay('4/3', 'en-US', 2026)).toBe('2026-04-03');
	});

	it('reads a year written first whatever the locale', () => {
		expect(readTypedDay('2026-11-25', 'en-US', 2026)).toBe('2026-11-25');
		expect(readTypedDay('2026.11.25', 'sk-SK', 2026)).toBe('2026-11-25');
	});

	it('refuses what isn’t a day', () => {
		for (const text of [
			'',
			'tomorrow',
			'31.2.2026',
			'25',
			'1.2.3.4',
			'25.11.226'
		])
			expect(readTypedDay(text, 'sk-SK', 2026)).toBeUndefined();
	});

	it('writes a day as the locale types it, and steps across months', () => {
		expect(typedDay('2026-11-25', 'en-US')).toBe('11/25/2026');
		expect(readTypedDay(typedDay('2026-03-04', 'sk-SK'), 'sk-SK', 2026)).toBe(
			'2026-03-04'
		);
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
	});
});
