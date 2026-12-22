import { describe, expect, it } from 'vitest';
import { shownTime, timeAxis } from './time-axis';

const at = (iso: string) => Date.parse(iso.length > 10 ? `${iso}Z` : iso);
const axisOf = (lo: string, hi: string, width = 600) =>
	timeAxis(at(lo), at(hi), width, (s) => s.length * 6, 'en-US');
const labels = (lo: string, hi: string, width?: number) =>
	axisOf(lo, hi, width).ticks.map((t) => t.label.replace(/\u202f/g, ' '));

describe('timeAxis', () => {
	it('names times within a day, and the day apart', () => {
		expect(labels('2026-03-05T08:10', '2026-03-05T17:40')).toEqual([
			'10:00 AM',
			'12:00 PM',
			'2:00 PM',
			'4:00 PM'
		]);
		expect(axisOf('2026-03-05T08:10', '2026-03-05T17:40').days).toBe(
			'Mar 5, 2026'
		);
	});

	it('names midnight by its day where the axis crosses one', () => {
		const axis = axisOf('2026-03-05T14:00', '2026-03-06T10:00');
		expect(axis.ticks.map((t) => t.label)).toContain('Mar 6, 2026');
		expect(axis.days).toBeUndefined();
	});

	it('lands on Mondays, first days of months and of years', () => {
		expect(labels('2026-03-01', '2026-04-04')).toEqual([
			'Mar 9, 2026',
			'Mar 16, 2026',
			'Mar 23, 2026',
			'Mar 30, 2026'
		]);
		expect(labels('2025-11-10', '2026-04-20')).toEqual([
			'Dec 2025',
			'Jan 2026',
			'Feb 2026',
			'Mar 2026',
			'Apr 2026'
		]);
		expect(labels('2019-05-01', '2026-02-01')).toEqual([
			'2020',
			'2021',
			'2022',
			'2023',
			'2024',
			'2025',
			'2026'
		]);
	});

	it('takes fewer ticks where the plot is narrow, none over another or past its ends', () => {
		const axis = axisOf('2019-05-01', '2026-02-01', 120);
		const place = (t: number) => ((t - axis.min) / (axis.max - axis.min)) * 120;
		expect(axis.ticks.length).toBeGreaterThan(1);
		let end = 0;
		for (const t of axis.ticks) {
			const half = t.label.length * 3;
			expect(place(t.at) - half).toBeGreaterThanOrEqual(end);
			end = place(t.at) + half;
		}
		expect(end).toBeLessThanOrEqual(120);
	});

	it('has room around a single moment, and reaches back to year 1', () => {
		const one = axisOf('2026-03-05T14:00', '2026-03-05T14:00');
		expect(one.min).toBeLessThan(one.max);
		expect(one.ticks.length).toBeGreaterThan(0);
		expect(labels('0001-01-01', '2026-01-01').length).toBeGreaterThan(1);
	});
});

describe('shownTime', () => {
	const read = (v: unknown, timeZone: string, key = 'at') =>
		shownTime(key, v, {}, { timeZone });
	it('keeps a day and a time with no zone as written, and moves a moment to the zone shown', () => {
		for (const zone of ['UTC', 'Europe/Prague', 'America/New_York']) {
			expect(read('2026-03-05', zone)).toBe(at('2026-03-05'));
			expect(read('2026-03-05T23:30:00', zone)).toBe(at('2026-03-05T23:30'));
			expect(read('2026-03', zone)).toBe(at('2026-03-01'));
		}
		expect(read('2026-03-05T23:30:00Z', 'Europe/Prague')).toBe(
			at('2026-03-06T00:30')
		);
		expect(read(at('2026-03-05T23:30') / 1000, 'Europe/Prague')).toBe(
			at('2026-03-06T00:30')
		);
	});
	it('reads no time in what shows no date', () => {
		expect(read('soon', 'UTC')).toBeUndefined();
		expect(read(12, 'UTC', 'price')).toBeUndefined();
		expect(read(null, 'UTC')).toBeUndefined();
	});
});
