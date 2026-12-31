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

describe('a leading zero groups nothing', () => {
	it.each([
		['0.5', 0.5, 'de-DE', '0.125', '0.125'],
		['0,5', 0.5, 'de-DE', '-0.125', '-0,125'],
		['0.5', 0.5, 'en-US', '0,300', undefined],
		['5', 5, 'de-DE', '1.300', '1300']
	])('over %s (%d) in %s, %s is written %s', (was, value, locale, typed, to) =>
		expect(typedNumber(was, value, locale)!.written(typed)).toBe(to)
	);
	it('reads so in a filter too', () => {
		expect(readTypedNumber('0.125', 'de-DE')).toBe(0.125);
		expect(readTypedNumber('0,300', 'en-US')).toBeUndefined();
	});
});

describe('digits a double doesn’t give back', () => {
	it.each([
		['5', '9007199254740993', '9007199254740993'],
		['5', '12345678901234567890', '12345678901234567890'],
		['5', '-1234567890123456789012', '-1234567890123456789012'],
		['1 004', '12345678901234567890', '12 345 678 901 234 567 890'],
		['0,5', '0,12345678901234567891', '0,12345678901234567891'],
		['0.5', '0.0000001', '0.0000001'],
		['0.50', '9007199254740993', '9007199254740993.00'],
		['5', '007', '7'],
		['5', '5.10', '5.1']
	])('over %s, %s is written %s', (was, typed, to) =>
		expect(
			typedNumber(
				was,
				Number(was.replace(',', '.').replace(' ', '')),
				'cs'
			)!.written(typed)
		).toBe(to)
	);
	it('are no limit for a filter, which would leave out another number', () => {
		expect(readTypedNumber('9007199254740993', 'en-US')).toBeUndefined();
		expect(readTypedNumber('9007199254740992', 'en-US')).toBe(2 ** 53);
	});
});

describe('a time typed with a day', () => {
	/** Changes `was`, shown at `wall` on the clock of `timeZone`, as a Slovak types `typed`. */
	function over(
		was: string | number,
		wall: string,
		typed: string,
		timeZone = 'UTC'
	) {
		const edit = typedDay(was, wall.slice(0, 10), 'sk', 2026, undefined, {
			wall: Date.parse(`${wall}Z`),
			timeZone,
			sourceZone: undefined
		})!;
		return edit.refused!(typed) ? 'refused' : edit.written(typed);
	}
	const UTC = '2026-07-12T08:00:00Z';
	const AT8 = '2026-07-12T08:00:00';
	it.each([
		[UTC, AT8, '13.7.2026 10:00', '2026-07-13T10:00:00Z'],
		[UTC, AT8, '13.7.2026', '2026-07-13T08:00:00Z'],
		[UTC, AT8, '2026-07-13T10:00:05+02:00', '2026-07-13T08:00:05Z'],
		[
			'2026-07-12T08:00:30Z',
			'2026-07-12T08:00:30',
			'13.7.2026 8:00',
			'2026-07-13T08:00:30Z'
		],
		['2026-07-12 08:00', AT8, '13.7.2026 9:05', '2026-07-13 09:05'],
		['12.7.2026 8:00', AT8, '13.7.2026 9:05', '13.7.2026 9:05'],
		['7/12/2026 8:00 AM', AT8, '13.7.2026 15:30', '7/13/2026 3:30 PM'],
		[
			'2026-07-12T08:00:00.000+02:00',
			'2026-07-12T06:00:00',
			'13.7.2026 23:30:00.5',
			'2026-07-14T01:30:00.500+02:00'
		],
		[
			Date.parse(UTC),
			AT8,
			'13.7.2026 10:00',
			String(Date.parse('2026-07-13T10:00Z'))
		],
		[
			Date.parse(UTC) / 1000,
			AT8,
			'13.7.2026 10:00',
			String(Date.parse('2026-07-13T10:00Z') / 1000)
		],
		['2026-07-12', '2026-07-12T00:00:00', '2026-07-13T00:00', '2026-07-13']
	])('over %s, shown at %s, %s gives %s', (was, wall, typed, to) =>
		expect(over(was, wall, typed)).toBe(to)
	);
	it('is on the clock the page shows, summer time or not', () => {
		const shown = '2026-07-12T10:00:00';
		const at = (typed: string) => over(UTC, shown, typed, 'Europe/Bratislava');
		expect(at('13.7.2026 10:00')).toBe('2026-07-13T08:00:00Z');
		expect(at('13.12.2026 10:00')).toBe('2026-12-13T09:00:00Z');
		expect(at('13.7.2026 0:30')).toBe('2026-07-12T22:30:00Z');
		// The clock skips it.
		expect(at('29.3.2026 2:30')).toBe('refused');
	});
	it.each([
		['2026-07-12', '2026-07-12T00:00:00', '13.7.2026 10:00'],
		['2026-07-12 08:00', AT8, '13.7.2026 8:00:05'],
		['2026-07-12 08:00', AT8, '2026-07-13T08:00Z'],
		[UTC, AT8, '13.7.2026 10:00:00.5'],
		[UTC, AT8, '13.7.2026 25:00'],
		[Date.parse(UTC) / 1000, AT8, '13.7.2026 10:00:00.5']
	])('is refused over %s, shown at %s: %s', (was, wall, typed) =>
		expect(over(was, wall, typed)).toBe('refused')
	);
	it('reads afternoon in the reader’s words', () => {
		const us = typedDay(UTC, '2026-07-12', 'en-US', 2026, undefined, {
			wall: Date.parse(UTC),
			timeZone: 'UTC',
			sourceZone: undefined
		})!;
		expect(us.written('7/13/2026, 3:30 PM')).toBe('2026-07-13T15:30:00Z');
		expect(us.written('7/13/2026, 12:05 am')).toBe('2026-07-13T00:05:00Z');
	});
});
