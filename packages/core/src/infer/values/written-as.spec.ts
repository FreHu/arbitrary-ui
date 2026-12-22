import { describe, expect, it } from 'vitest';
import { booleanWrittenAs, dayWrittenAs, numberWrittenAs } from './written-as';

describe('dayWrittenAs', () => {
	it('keeps a time with AM or PM', () => {
		expect(
			dayWrittenAs('9/12/2022 10:52:43 AM', '2022-09-12', '2022-10-03')
		).toBe('10/3/2022 10:52:43 AM');
	});

	it('keeps the order, the separators and the padding of the cell it replaces', () => {
		expect(dayWrittenAs('15.03.2024', '2024-03-15', '2024-03-20')).toBe(
			'20.03.2024'
		);
		expect(dayWrittenAs('5. 3. 2024', '2024-03-05', '2024-12-01')).toBe(
			'1. 12. 2024'
		);
		expect(dayWrittenAs('03/15/2024', '2024-03-15', '2025-01-02')).toBe(
			'01/02/2025'
		);
		expect(dayWrittenAs('2024/03/15', '2024-03-15', '2024-04-01')).toBe(
			'2024/04/01'
		);
	});

	it('keeps what follows the day: a time, a zone', () => {
		expect(
			dayWrittenAs('2024-03-15T10:30:00+01:00', '2024-03-15', '2024-03-20')
		).toBe('2024-03-20T10:30:00+01:00');
		expect(dayWrittenAs('15.03.2024 10:30', '2024-03-15', '2024-03-16')).toBe(
			'16.03.2024 10:30'
		);
	});

	it('gives nothing where the cell alone doesn’t say whether the day or the month comes first, or is written another way', () => {
		expect(
			dayWrittenAs('03.03.2024', '2024-03-03', '2024-03-20')
		).toBeUndefined();
		expect(
			dayWrittenAs('15 Mar 2024', '2024-03-15', '2024-03-20')
		).toBeUndefined();
		expect(
			dayWrittenAs('15.03.2024', '2024-04-15', '2024-03-20')
		).toBeUndefined();
	});

	it('moves seconds or milliseconds by whole days, the time of day kept', () => {
		const ms = Date.UTC(2024, 2, 15, 10, 30, 5, 250);
		expect(dayWrittenAs(ms, '2024-03-15', '2024-03-20')).toBe(
			String(Date.UTC(2024, 2, 20, 10, 30, 5, 250))
		);
		expect(dayWrittenAs(ms / 1000, '2024-03-15', '2024-03-14')).toBe(
			String(Date.UTC(2024, 2, 14, 10, 30, 5, 250) / 1000)
		);
		// Shown a day later, in a zone ahead of UTC.
		const late = Date.UTC(2024, 2, 15, 23, 30);
		expect(dayWrittenAs(late, '2024-03-16', '2024-03-17')).toBe(
			String(late + 86_400_000)
		);
		expect(dayWrittenAs(12345, '2024-03-15', '2024-03-20')).toBeUndefined();
	});
});

describe('numberWrittenAs', () => {
	it('keeps the decimal separator and how many digits follow it', () => {
		expect(numberWrittenAs('1004.40', 12.5)).toBe('12.50');
		expect(numberWrittenAs('1004,40', 12.5)).toBe('12,50');
		expect(numberWrittenAs('7', 12)).toBe('12');
		// What was typed is never rounded away.
		expect(numberWrittenAs('7', 12.5)).toBe('12.5');
		expect(numberWrittenAs('-3.5', -0.25)).toBe('-0.25');
	});

	it('keeps what groups the thousands', () => {
		expect(numberWrittenAs('1 004,40', 1234567.5)).toBe('1 234 567,50');
		expect(numberWrittenAs('1,004.40', 1234567.5)).toBe('1,234,567.50');
		expect(numberWrittenAs("1'004", 25000)).toBe("25'000");
		expect(numberWrittenAs('12 000', 950)).toBe('950');
	});

	it('gives nothing where one character could group digits or be the decimal separator, or the cell is no number', () => {
		expect(numberWrittenAs('1,234', 5)).toBeUndefined();
		expect(numberWrittenAs('1.234', 5)).toBeUndefined();
		expect(numberWrittenAs('about 12', 5)).toBeUndefined();
		expect(numberWrittenAs('12', Number.NaN)).toBeUndefined();
	});
});

describe('booleanWrittenAs', () => {
	it('writes the other word of the pair, in the cell’s capitals', () => {
		expect(booleanWrittenAs('Y', false)).toBe('N');
		expect(booleanWrittenAs('yes', false)).toBe('no');
		expect(booleanWrittenAs('No', true)).toBe('Yes');
		expect(booleanWrittenAs('TRUE', false)).toBe('FALSE');
		expect(booleanWrittenAs('0', true)).toBe('1');
		expect(booleanWrittenAs('true', true)).toBe('true');
	});

	it('gives nothing for a word of no pair', () => {
		expect(booleanWrittenAs('paid', true)).toBeUndefined();
	});
});
