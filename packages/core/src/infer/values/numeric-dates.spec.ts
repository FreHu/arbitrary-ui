import { describe, expect, it } from 'vitest';
import { numericDates } from './numeric-dates';

describe('numericDates', () => {
	it.each([
		[
			['15.03.2024', '1.2.2024'],
			['2024-03-15', '2024-02-01']
		],
		[
			['15. 3. 2024', '1. 12. 2023'],
			['2024-03-15', '2023-12-01']
		],
		[
			['15.03.2024 14:30', '01.04.2024 09:05:07'],
			['2024-03-15T14:30', '2024-04-01T09:05:07']
		],
		[
			['03/04/2024', '15/03/2024'],
			['2024-04-03', '2024-03-15']
		],
		[
			['15-03-2024', '01-12-2023'],
			['2024-03-15', '2023-12-01']
		]
	])('%j reads day first as %j', (cells, expected) => {
		expect(numericDates(cells)).toEqual(expected);
	});

	it('reads a column the cells prove month first', () => {
		expect(numericDates(['03/15/2024', '4/3/2024'])).toEqual([
			'2024-03-15',
			'2024-04-03'
		]);
	});

	it('leaves a column that fits both orders as text', () => {
		expect(numericDates(['03/04/2024'])).toBeUndefined();
		expect(numericDates(['03/04/2024', '05/06/2024'])).toBeUndefined();
	});

	it('leaves a column that fits neither, or holds another form, as text', () => {
		expect(numericDates(['15/15/2024'])).toBeUndefined();
		expect(numericDates(['15.03.2024', '2024-03-15'])).toBeUndefined();
		expect(numericDates(['15.03.2024', 'n/a'])).toBeUndefined();
		// A day-first dot and a month-first slash are two conventions in one column.
		expect(numericDates(['15.03.2024', '03/15/2024'])).toBeUndefined();
		// Separators that differ within a column.
		expect(numericDates(['15/03/2024', '16-03-2024'])).toBeUndefined();
	});

	it('refuses days and times that do not exist, and years outside 1900 to 2099', () => {
		expect(numericDates(['31.02.2024'])).toBeUndefined();
		expect(numericDates(['15.03.2024 24:00'])).toBeUndefined();
		expect(numericDates(['15.03.1850'])).toBeUndefined();
		expect(numericDates(['15.03.2300'])).toBeUndefined();
		expect(numericDates([])).toBeUndefined();
	});

	it.each([
		[
			['9/12/2022 10:52:43 AM', '9/14/2022 3:05:00 PM'],
			['2022-09-12T10:52:43', '2022-09-14T15:05:00']
		],
		// The clock's twelve: midnight and noon.
		[
			['9/13/2022 12:00:00 AM', '9/13/2022 12:30 PM'],
			['2022-09-13T00:00:00', '2022-09-13T12:30']
		],
		// Lower case, dots, no space, the narrow space newer .NET and browsers put there.
		[
			['9/12/2022 10:52 a.m.', '9/12/2022 1:05pm', '9/12/2022 1:05\u202fPM'],
			['2022-09-12T10:52', '2022-09-12T13:05', '2022-09-12T13:05']
		],
		// As JavaScript writes a date for an American reader.
		[['9/12/2022, 10:52:43 AM'], ['2022-09-12T10:52:43']]
	])(
		'reads %j, which no cell settles, month first as %j',
		(cells, expected) => {
			expect(numericDates(cells)).toEqual(expected);
		}
	);

	it('reads AM and PM day first where a cell says so, or dots do', () => {
		expect(
			numericDates(['9/12/2022 10:52:43 AM', '15/12/2022 1:00:00 PM'])
		).toEqual(['2022-12-09T10:52:43', '2022-12-15T13:00:00']);
		expect(numericDates(['9.12.2022 10:52 PM'])).toEqual(['2022-12-09T22:52']);
	});

	it('leaves AM and PM as text where cells contradict each other, or the time is none', () => {
		expect(
			numericDates(['15/12/2022 1:00 PM', '12/15/2022 1:00 PM'])
		).toBeUndefined();
		expect(numericDates(['9/12/2022 13:00 PM'])).toBeUndefined();
		expect(numericDates(['9/12/2022 0:30 AM'])).toBeUndefined();
		expect(numericDates(['9/12/2022 10 AM'])).toBeUndefined();
	});

	it('reads the date .NET writes where none was set, beside others', () => {
		expect(
			numericDates(['9/12/2022 10:52:43 AM', '1/1/0001 12:00:00 AM'])
		).toEqual(['2022-09-12T10:52:43', '0001-01-01T00:00:00']);
		expect(numericDates(['31.12.2022 9:00:00', '01.01.0001 0:00:00'])).toEqual([
			'2022-12-31T09:00:00',
			'0001-01-01T00:00:00'
		]);
	});

	it('reads times alone with AM and PM on the 24-hour clock', () => {
		expect(numericDates(['10:52 a.m.', '1:05:09 PM', '12:00 AM'])).toEqual([
			'10:52',
			'13:05:09',
			'00:00'
		]);
		// On the 24-hour clock already, or not all times.
		expect(numericDates(['10:52', '13:05'])).toBeUndefined();
		expect(numericDates(['10:52 AM', '13:05'])).toBeUndefined();
		expect(numericDates(['10:52 AM', '9/12/2022 10:52 AM'])).toBeUndefined();
	});

	it('leaves versions with a year-sized last part and two-digit years alone', () => {
		expect(numericDates(['1.2.24'])).toBeUndefined();
		expect(numericDates(['15.03.24'])).toBeUndefined();
	});
});
