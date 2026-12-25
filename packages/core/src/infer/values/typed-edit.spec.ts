import { describe, expect, it } from 'vitest';
import {
	numberText,
	readTypedNumber,
	typedDay,
	typedNumber
} from './typed-edit';

describe('typedDay', () => {
	it('starts with the day as the reader’s locale writes one, and writes it back as the cell does', () => {
		const us = typedDay('2026-07-12T08:00:00Z', '2026-07-12', 'en-US', 2026)!;
		expect(us.text).toBe('7/12/2026');
		expect(us.written('7/20/2026')).toBe('2026-07-20T08:00:00Z');
		const cs = typedDay('15.03.2024', '2024-03-15', 'cs', 2026)!;
		expect(cs.text).toBe('15. 3. 2024');
		expect(cs.written('20. 3. 2024')).toBe('20.03.2024');
		// The month as a word, and no year: this one.
		expect(us.written('Aug 3')).toBe('2026-08-03T08:00:00Z');
	});

	it('moves milliseconds by whole days', () => {
		const ms = Date.UTC(2026, 6, 12, 8, 0);
		const edit = typedDay(ms, '2026-07-12', 'en-US', 2026)!;
		expect(edit.written('7/13/2026')).toBe(String(ms + 86_400_000));
	});

	it('gives nothing to write for what isn’t a day', () => {
		const edit = typedDay('2026-07-12', '2026-07-12', 'en-US', 2026)!;
		expect(edit.written('TBD')).toBeUndefined();
	});

	it('is not offered where the cell’s spelling has no writer, or its day and month could be either', () => {
		expect(
			typedDay('12 Jul 2026', '2026-07-12', 'en-US', 2026)
		).toBeUndefined();
		expect(typedDay('03.03.2024', '2024-03-03', 'cs', 2026)).toBeUndefined();
	});

	it('goes by the order of its column where the cell’s day and month are alike', () => {
		const us = typedDay('03/03/2026', '2026-03-03', 'en-GB', 2026, 'mdy')!;
		expect(us.text).toBe('03/03/2026');
		expect(us.written('04/03/2026')).toBe('03/04/2026');
		const gb = typedDay('03/03/2026', '2026-03-03', 'en-US', 2026, 'dmy')!;
		expect(gb.written('4/3/2026')).toBe('03/04/2026');
	});

	it('moves a moment shown on another day than it is written on by as many days', () => {
		const edit = typedDay('2026-07-12T00:30:00Z', '2026-07-11', 'en-US', 2026)!;
		expect(edit.text).toBe('7/11/2026');
		expect(edit.written('7/14/2026')).toBe('2026-07-15T00:30:00Z');
	});
});

describe('typedNumber', () => {
	it('starts with the number in the reader’s spelling, the cell’s digits kept, and writes it back as the cell does', () => {
		const en = typedNumber('10.50', 10.5, 'en-US')!;
		expect(en.text).toBe('10.50');
		expect(en.written('8.2')).toBe('8.20');
		const cs = typedNumber('10.50', 10.5, 'cs')!;
		expect(cs.text).toBe('10,50');
		expect(cs.written('8,2')).toBe('8.20');
		expect(cs.written('8.25')).toBe('8.25');
		const grouped = typedNumber('1 004,40', 1004.4, 'en-US')!;
		expect(grouped.text).toBe('1004.40');
		expect(grouped.written('25000')).toBe('25 000,00');
	});

	it('gives nothing to write for what isn’t a number', () => {
		expect(typedNumber('7', 7, 'en-US')!.written('about 8')).toBeUndefined();
	});

	it('is not offered where the cell’s spelling has no writer', () => {
		expect(typedNumber('1,234', 1234, 'en-US')).toBeUndefined();
		expect(typedNumber('1e3', 1000, 'en-US')).toBeUndefined();
	});
});

describe('readTypedNumber', () => {
	it('reads digits grouped as the reader’s locale groups them, and no others', () => {
		expect(readTypedNumber('1,300.50', 'en-US')).toBe(1300.5);
		expect(readTypedNumber('1,234', 'en-US')).toBe(1234);
		expect(readTypedNumber('-1.234.567,5', 'de-DE')).toBe(-1234567.5);
		expect(readTypedNumber('1.300', 'de-DE')).toBe(1300);
		expect(readTypedNumber('1.3', 'de-DE')).toBe(1.3);
		expect(readTypedNumber("1'300", 'de-CH')).toBe(1300);
		for (const other of ['12,34', '1,30', '1,2345', '1,300,5', '1.300,50'])
			expect(readTypedNumber(other, 'en-US')).toBeUndefined();
	});

	it('reads the locale’s decimal separator or a dot', () => {
		expect(readTypedNumber('12,5', 'cs')).toBe(12.5);
		expect(readTypedNumber('12.5', 'cs')).toBe(12.5);
		expect(readTypedNumber('1 250', 'cs')).toBe(1250);
		expect(readTypedNumber('', 'en-US')).toBeUndefined();
	});
	it('reads back what numberText writes', () => {
		expect(numberText(1234.5, 'cs')).toBe('1234,5');
		expect(numberText(1234.5, 'en-US')).toBe('1234.5');
		expect(readTypedNumber(numberText(-0.125, 'sk'), 'sk')).toBe(-0.125);
	});
});
