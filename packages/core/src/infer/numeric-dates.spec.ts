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

	it('leaves versions with a year-sized last part and two-digit years alone', () => {
		expect(numericDates(['1.2.24'])).toBeUndefined();
		expect(numericDates(['15.03.24'])).toBeUndefined();
	});
});
