import { describe, expect, it } from 'vitest';
import { formatValue } from '../values';
import { headingUnit } from './heading-unit';

const shown = (key: string, v: number) =>
	formatValue(key, v, undefined, { locale: 'en-US', timeZone: 'UTC' }).text;

describe('a unit in brackets at the end of a heading', () => {
	it.each([
		['Wait (ms)', 1500, '1.5 s'],
		['Wait [ms]', 1500, '1.5 s'],
		['wait_(ms)', 1500, '1.5 s'],
		['Wait(ms)', 1500, '1.5 s'],
		['Pause (s)', 2, '2 s'],
		['Time(s)', 2, '2 s'],
		['Wait (\u00b5s)', 400, '400 µs'],
		['Wait (\u03bcs)', 400, '400 µs'],
		['Travel time (h)', 3, '3 h'],
		['Weight (kg)', 72.5, '72.5 kg'],
		['Weight [Kg]', 72.5, '72.5 kg'],
		['Sugar (g)', 5, '5 g'],
		['Distance (m)', 5, '5 m'],
		['Speed (km/h)', 50, '50 km/h'],
		['Temp (°C)', 21, '21°C'],
		['Temp (F)', 70, '70°F'],
		['Growth (%)', 12, '12%'],
		['Price [USD]', 19.99, '$19.99'],
		['Revenue (€)', 1234.5, '€1,234.50'],
		['File (bytes)', 5000, '5 KB']
	])('%s: %d shows as %s', (key, v, text) => {
		expect(shown(key, v)).toBe(text);
	});

	it.each([
		['a plural', 'Item(s)'],
		['another plural', 'Period(s)'],
		['a minimum, or minutes', 'Latency (min)'],
		['a home match', 'Goals (h)'],
		['millions', 'Revenue (MM)'],
		['a state', 'Voters (MS)'],
		['a market', 'Sales (US)'],
		['a note', 'Weight (est.)'],
		['a unit and more', 'Price (USD per kg)'],
		['brackets alone', '(ms)'],
		['brackets not at the end', 'Wait (ms) total'],
		['unlike brackets', 'Wait (ms]']
	])('is none in %s: %s', (_, key) => {
		expect(headingUnit(key)).toBeUndefined();
	});
});
