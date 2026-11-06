import { describe, expect, it } from 'vitest';
import {
	parseClock,
	parseDuration,
	parseGoDuration,
	parseIsoDuration
} from './durations';
import { compareValues } from './table';
import { formatValue } from './values';

const o = { locale: 'en-US' };

describe('durations written as text', () => {
	it('ISO 8601: time parts, days and weeks are exact', () => {
		expect(parseIsoDuration('PT1H30M')).toEqual({ ms: 5_400_000 });
		expect(parseIsoDuration('P1DT12H')?.ms).toBe(129_600_000);
		expect(parseIsoDuration('P2W')?.ms).toBe(14 * 86_400_000);
		expect(parseIsoDuration('PT0,5S')?.ms).toBe(500);
		expect(parseIsoDuration('-PT45S')?.ms).toBe(-45_000);
	});
	it('ISO 8601: years and months are estimated and kept as written', () => {
		expect(parseIsoDuration('P1Y2M')?.calendar).toBe('1 y 2 mo');
		expect(parseIsoDuration('P1M')!.ms).toBeGreaterThan(
			parseIsoDuration('P4W')!.ms
		);
	});
	it('ISO 8601: an empty or dangling period is not a duration', () => {
		for (const s of ['P', 'PT', 'P1DT', 'P1H', 'PROD'])
			expect(parseIsoDuration(s)).toBeUndefined();
	});
	it('Go durations', () => {
		expect(parseGoDuration('1h30m')?.ms).toBe(5_400_000);
		expect(parseGoDuration('250ms')?.ms).toBe(250);
		expect(parseGoDuration('1.5s')?.ms).toBe(1500);
		expect(parseGoDuration('-2m')?.ms).toBe(-120_000);
		expect(parseGoDuration('5 m')).toBeUndefined();
	});
	it('clocks: h:mm:ss with .NET days, or m:ss', () => {
		expect(parseClock('01:23:45')?.ms).toBe(5_025_000);
		expect(parseClock('1.02:03:04.5')?.ms).toBe(93_784_500);
		expect(parseClock('3:45')?.ms).toBe(225_000);
		expect(parseClock('1.03:45')).toBeUndefined();
		expect(parseClock('1:75')).toBeUndefined();
	});
	it('clocks and Go units need a key that says duration; ISO does not', () => {
		expect(parseDuration('12:30', false)).toBeUndefined();
		expect(parseDuration('5m', false)).toBeUndefined();
		expect(parseDuration('PT5M', false)?.ms).toBe(300_000);
	});
});

describe('formatting them', () => {
	it('shows the length like numeric durations, with the original in the tooltip', () => {
		expect(formatValue('cookTime', 'PT1H30M', undefined, o)).toMatchObject({
			kind: 'duration',
			text: '1.5 h',
			title: 'PT1H30M · 1 h 30 min · 5,400,000 ms'
		});
		expect(formatValue('timeout', '250ms', undefined, o).text).toBe('250 ms');
		expect(formatValue('length', '3:45', undefined, o).text).toBe('3.8 min');
		expect(formatValue('subscriptionPeriod', 'P1Y', undefined, o).text).toBe(
			'1 y'
		);
	});
	it('a time of day under another key stays text', () => {
		expect(formatValue('opens', '12:30', undefined, o).kind).toBe('text');
	});
	it('a duration hint reads text durations too', () => {
		expect(
			formatValue('x', '01:30:00', undefined, o, { format: 'duration' }).text
		).toBe('1.5 h');
	});
	it('sort by length, not as text', () => {
		const sorted = ['PT1H30M', 'PT45M', 'P1D'].sort(compareValues);
		expect(sorted).toEqual(['PT45M', 'PT1H30M', 'P1D']);
		expect(['1h', '45m'].sort(compareValues)).toEqual(['45m', '1h']);
	});
});
