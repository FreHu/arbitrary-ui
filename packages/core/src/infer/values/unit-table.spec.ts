import { describe, expect, it } from 'vitest';
import { meetingUnit, unitConverter } from './unit-table';

const convert = (n: number, from: string, to: string) =>
	unitConverter(from, to)?.(n);

describe('units of weight, length, area, volume, speed and frequency', () => {
	it.each([
		[7, 'pound', 'kilogram', 3.17514659],
		[1, 'ounce', 'gram', 28.349523125],
		[5, 'kilogram', 'gram', 5000],
		[250, 'mg', 'gram', 0.25],
		[2, 't', 'kilogram', 2000],
		[8.2, 'kilogram', 'gram', 8200],
		[1, 'mile', 'kilometer', 1.609344],
		[12, 'inch', 'foot', 1],
		[3, 'foot', 'yard', 1],
		[1, 'acre', 'm²', 4046.8564224],
		[1, 'hectare', 'm²', 10_000],
		[1, 'm³', 'liter', 1000],
		[36, 'kilometer-per-hour', 'meter-per-second', 10],
		[60, 'mile-per-hour', 'kilometer-per-hour', 96.56064],
		[2.4, 'GHz', 'MHz', 2400],
		[68, 'fahrenheit', 'celsius', 20],
		[-40, 'celsius', 'fahrenheit', -40],
		[21.5, 'celsius', 'fahrenheit', 70.7],
		[0, 'K', 'celsius', -273.15],
		[20, 'celsius', 'K', 293.15],
		[32, 'fahrenheit', 'K', 273.15]
	])('%d %s in %s is %d', (n, from, to, is) => {
		expect(convert(n, from, to)).toBe(is);
	});

	it.each([
		['celsius', 'kilogram'],
		['kilogram', 'liter'],
		['nm', 'mile'],
		['MB', 'GB']
	])('%s does not convert into %s', (from, to) => {
		expect(unitConverter(from, to)).toBeUndefined();
	});

	it.each([
		[['kilogram', 'gram'], 'gram'],
		[['pound', 'kilogram'], 'kilogram'],
		[['pound', 'kilogram', 'gram'], 'gram'],
		[['pound', 'ounce'], 'ounce'],
		[['mile', 'kilometer'], 'kilometer'],
		[['ms', 's'], 'ms'],
		[['fahrenheit', 'celsius'], 'celsius'],
		[['K', 'celsius'], 'celsius'],
		[['fahrenheit', 'K'], 'K']
	])('%j meet in %s', (units, unit) => {
		expect(meetingUnit(units)).toBe(unit);
		expect(meetingUnit(units.toReversed())).toBe(unit);
	});
});
