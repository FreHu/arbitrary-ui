import { describe, expect, it } from 'vitest';
import { formatValue } from '../values';

const fmt = (key: string, v: unknown, locale = 'en-US', parent?: unknown) =>
	formatValue(key, v, parent, { locale });

describe('units a key ends in', () => {
	it.each([
		['weightKg', 72.5, '72.5 kg'],
		['distance_km', 12.345, '12.35 km'],
		['heightCm', 180, '180 cm'],
		['elevationM', 1603, '1,603 m'],
		['speedKmh', 90, '90 km/h'],
		['tempC', 21.5, '21.5°C'],
		['tempF', 70, '70°F'],
		['volumeL', 1.5, '1.5 L'],
		['distanceMiles', 3, '3 mi']
	])('%s: %s reads as %s', (key, v, text) => {
		expect(fmt(key, v).text).toBe(text);
	});
	it('in the UI locale', () => {
		expect(fmt('weightKg', 72.5, 'cs-CZ').text).toBe('72,5 kg');
	});
	it('a one-letter unit only as a suffix', () => {
		expect(fmt('m', 3).text).toBe('3');
		expect(fmt('c', 3).text).toBe('3');
	});
	it('a one-letter unit only after a word for what it measures', () => {
		// Millions, a color channel, minutes: not metres or grams.
		expect(fmt('populationM', 8.4).text).toBe('8.4');
		expect(fmt('colorG', 128).text).toBe('128');
		expect(fmt('delayM', 5).text).toBe('5');
		expect(fmt('proteinG', 12).text).toBe('12 g');
		expect(fmt('waterL', 2).text).toBe('2 L');
	});
	it('a gallon only as the key says: US or imperial, else as written', () => {
		expect(fmt('fuelGal', 12).text).toBe('12 gal');
		expect(fmt('fuelGal', 12, 'en-GB').text).toBe('12 gal');
		expect(fmt('fuelUsGal', 12).text).toBe('12 gal');
		expect(fmt('fuelUsGal', 12, 'en-GB').text).toBe('12 US gal');
		expect(fmt('fuelUkGal', 12, 'en-GB').text).toBe('12 imp gal');
	});
	it('money and spans win over a unit', () => {
		expect(fmt('pricePerKg', 120, 'en-US', { currency: 'EUR' }).kind).toBe(
			'money'
		);
		expect(fmt('pricePerKg', 120).kind).toBe('number');
		expect(fmt('pricePerKg', 120).text).toBe('120');
		expect(fmt('timeoutM', 5).text).toBe('5');
	});
});
