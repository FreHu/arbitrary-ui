import { describe, expect, it } from 'vitest';
import {
	parseClock,
	parseDuration,
	parseGoDuration,
	parseIsoDuration
} from './durations';
import { clockReadingOf, compareValues } from '../table';
import { columnKey } from '../shape';
import { rowsOf } from '../infer-testing';
import { formatValue } from '../values';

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
	it('a number and its unit, a space between them or not', () => {
		const read = (s: string) => parseDuration(s, true)?.ms;
		expect(['4 ms', '2 s', '1.5 h', '5 m', '-3 s'].map(read)).toEqual([
			4, 2000, 5_400_000, 300_000, -3000
		]);
		expect(
			['1 h 30 min', '1m 30s', '2 hours 5 minutes', '1 week', '3 Days'].map(
				read
			)
		).toEqual([5_400_000, 90_000, 7_500_000, 604_800_000, 259_200_000]);
		expect(['12 sec.', '2,5 s', '1,234.5 ms', '12 500 ms'].map(read)).toEqual([
			12_000, 2500, 1234.5, 12_500
		]);
	});
	it('no length: another unit, words around it, or a number that could be two', () => {
		for (const s of ['5 kg', '3 M', '2 s ago', 'in 2 s', '4', 's', '2,495 ms'])
			expect(parseDuration(s, true), s).toBeUndefined();
		expect(parseDuration('4 ms', false)).toBeUndefined();
		expect(parseDuration('12 m', true, { go: false })).toBeUndefined();
	});
	it('microseconds with the micro sign, the Greek mu or a u', () => {
		for (const u of ['\u00b5s', '\u03bcs', 'us']) {
			expect(parseDuration(`400${u}`, true)?.ms, u).toBeCloseTo(0.4);
			expect(parseDuration(`400 ${u}`, true)?.ms, u).toBeCloseTo(0.4);
			expect(parseDuration(`1ms400${u}`, true)?.ms, u).toBeCloseTo(1.4);
		}
		for (const key of ['wait_\u00b5s', 'wait_\u03bcs'])
			expect(formatValue(key, 400, undefined, o).text, key).toBe('400 µs');
	});
	it('clocks: h:mm:ss with .NET days, and m:ss only when asked', () => {
		expect(parseClock('01:23:45')?.ms).toBe(5_025_000);
		expect(parseClock('1.02:03:04.5')?.ms).toBe(93_784_500);
		expect(parseClock('3:45')).toBeUndefined();
		expect(parseClock('3:45', 'm:ss')?.ms).toBe(225_000);
		expect(parseClock('3:45', 'h:mm')?.ms).toBe(13_500_000);
		expect(parseClock('1.03:45')).toBeUndefined();
		expect(parseClock('1:75')).toBeUndefined();
	});
	it('clocks and Go units need a key that says duration; ISO does not', () => {
		expect(parseDuration('12:30', false)).toBeUndefined();
		expect(parseDuration('5m', false)).toBeUndefined();
		expect(parseDuration('PT5M', false)?.ms).toBe(300_000);
		expect(parseDuration('12m', true, { go: false })).toBeUndefined();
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
		expect(formatValue('length', '1:03:45', undefined, o).text).toBe('1.1 h');
		expect(formatValue('subscriptionPeriod', 'P1Y', undefined, o).text).toBe(
			'1 y'
		);
	});
	it('a two-part clock may be h:mm or m:ss: shown as written, marked', () => {
		// A flight's 2:15 is hours, a track's minutes.
		for (const key of ['duration', 'flightDuration', 'length']) {
			const f = formatValue(key, '2:15', undefined, o);
			expect(f.text, key).toBe('2:15');
			expect(f.unclear, key).toBeTruthy();
		}
		const fromOptions = formatValue('x', '7:30', undefined, o, {
			format: 'duration'
		});
		expect([fromOptions.text, !!fromOptions.unclear]).toEqual(['7:30', true]);
	});
	it('a sourceClock option says what a two-part clock counts', () => {
		const as = (sourceClock: 'h:mm' | 'm:ss') =>
			formatValue('flightDuration', '2:15', undefined, o, { sourceClock });
		expect(as('h:mm').text).toBe('2.3 h');
		expect(as('h:mm').unclear).toBeUndefined();
		expect(as('m:ss').text).toBe('2.3 min');
	});
	it('one clock with hours settles its column on m:ss: "45:00" beside "1:00:00"', () => {
		const len = columnKey('length');
		const rows = rowsOf([{ length: '45:00' }, { length: '1:00:00' }]);
		const fieldOptions = clockReadingOf(rows, len);
		expect(fieldOptions).toEqual({
			sourceClock: 'm:ss',
			settledBy: { sourceClock: 'values' }
		});
		expect(
			formatValue('length', '45:00', undefined, o, fieldOptions).text
		).toBe('45 min');
		// Two-part clocks alone stay unsettled.
		expect(clockReadingOf(rows.slice(0, 1), len)).toBeUndefined();
		// A stated reading stands.
		expect(clockReadingOf(rows, len, { sourceClock: 'h:mm' })).toEqual({
			sourceClock: 'h:mm'
		});
	});
	it("a length in Go's units is a distance: 12m is metres", () => {
		expect(formatValue('length', '12m', undefined, o).text).toBe('12m');
		expect(formatValue('duration', '12m', undefined, o).text).toBe('12 min');
	});
	it('a time of day under another key stays text', () => {
		expect(formatValue('opens', '12:30', undefined, o).kind).toBe('text');
	});
	it('a duration option reads text durations too', () => {
		expect(
			formatValue('x', '01:30:00', undefined, o, { format: 'duration' }).text
		).toBe('1.5 h');
	});
	it('sort by length, not as text', () => {
		const sorted = ['PT1H30M', 'PT45M', 'P1D'].sort(compareValues);
		expect(sorted).toEqual(['PT45M', 'PT1H30M', 'P1D']);
		expect(['1h', '45m'].sort(compareValues)).toEqual(['45m', '1h']);
		// Two-part clocks sort the same read either way.
		expect(['3:00', '2:15'].sort(compareValues)).toEqual(['2:15', '3:00']);
	});
});
