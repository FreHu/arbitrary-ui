import { describe, expect, it } from 'vitest';
import { holdsTimes, weekHourCounts, weekHourReader } from './week-hours';

/** Reads `v` as a column of times does. */
const weekHourOf = (v: unknown, timeZone?: string) =>
	weekHourReader('at', timeZone)(v);
import { applyFilters } from '../filters';

describe('weekHourOf', () => {
	it('counts a timestamp with an offset on its own clock, not the reader’s', () => {
		// 2024-03-04 is a Monday. The same instant is 03:00 in Prague and 21:00 the day before in New York.
		expect(weekHourOf('2024-03-04T03:15:00+01:00', 'UTC')).toEqual({
			weekday: 1,
			hour: 3
		});
		expect(weekHourOf('2024-03-03T21:15:00-05:00', 'Asia/Tokyo')).toEqual({
			weekday: 7,
			hour: 21
		});
		expect(weekHourOf('2024-03-04T03:15:00Z', 'Europe/Prague')).toEqual({
			weekday: 1,
			hour: 3
		});
		expect(weekHourOf('2024-03-04 03:15+0100')).toEqual({
			weekday: 1,
			hour: 3
		});
	});

	it('counts a timestamp without an offset as written, as its cell shows it', () => {
		expect(weekHourOf('2024-03-09T23:59:59', 'Pacific/Auckland')).toEqual({
			weekday: 6,
			hour: 23
		});
		expect(weekHourOf('2024-03-09 00:00')).toEqual({ weekday: 6, hour: 0 });
	});

	it('keeps each side of a daylight-saving change on the hour written', () => {
		// Prague moves from 02:00 CET to 03:00 CEST on Sunday 2024-03-31.
		expect(weekHourOf('2024-03-31T01:30:00+01:00')).toEqual({
			weekday: 7,
			hour: 1
		});
		expect(weekHourOf('2024-03-31T03:30:00+02:00')).toEqual({
			weekday: 7,
			hour: 3
		});
	});

	it('counts epoch moments in the zone dates are shown in, across daylight saving', () => {
		const before = Date.UTC(2024, 2, 31, 0, 30) / 1000;
		const after = Date.UTC(2024, 2, 31, 1, 30) / 1000;
		expect(weekHourOf(before, 'Europe/Prague')).toEqual({
			weekday: 7,
			hour: 1
		});
		expect(weekHourOf(after, 'Europe/Prague')).toEqual({ weekday: 7, hour: 3 });
		expect(weekHourOf(after * 1000, 'UTC')).toEqual({ weekday: 7, hour: 1 });
		expect(
			weekHourOf(`/Date(${Date.UTC(2024, 2, 4, 3)})/`, 'America/New_York')
		).toEqual({ weekday: 7, hour: 22 });
	});

	it('finds no hour in a day alone, a month, text or an invalid time', () => {
		for (const v of [
			'2024-03-04',
			'2024-03',
			'2024-W10',
			'soon',
			'2024-02-30T10:00:00Z',
			'2024-03-04T24:00:00Z',
			null,
			true,
			42
		])
			expect(weekHourOf(v, 'UTC')).toBeUndefined();
	});
});

describe('weekHourCounts', () => {
	it('counts into a Monday-first grid and the values with no time apart', () => {
		const { grid, untimed } = weekHourCounts(
			[
				'2024-03-04T09:05:00+01:00',
				'2024-03-11T09:55:00-07:00',
				'2024-03-10T23:00:00Z',
				'2024-03-04',
				undefined
			],
			weekHourReader('at', 'UTC')
		);
		expect(grid).toHaveLength(7);
		expect(grid.every((r) => r.length === 24)).toBe(true);
		expect(grid[0][9]).toBe(2);
		expect(grid[6][23]).toBe(1);
		expect(grid.flat().reduce((a, b) => a + b)).toBe(3);
		expect(untimed).toBe(2);
	});

	it('tells a column of times from one of days', () => {
		expect(holdsTimes(['2024-03-04', '2024-03-05'], weekHourReader('at'))).toBe(
			false
		);
		expect(
			holdsTimes(['2024-03-04', '2024-03-05T10:00:00Z'], weekHourReader('at'))
		).toBe(true);
	});
});

describe('a column whose numbers state their unit', () => {
	// 2023-11-14T22:13:20Z, a Tuesday, and a day later.
	it.each<[string, unknown[]]>([
		['startMicros', [1700000000000000, 1700090000000000]],
		['startTimeUnixNano', ['1700000000000000000', '1700090000000000000']]
	])('keeps the moments of a weekday, as %s writes them', (column, values) => {
		const rows = values.map((v, i) => ({ key: i, cells: { [column]: v } }));
		const kept = applyFilters(
			rows,
			new Map([[column, { kind: 'dates', weekday: 2, hour: 22 }]]),
			'UTC'
		);
		expect(kept.map((r) => r.key)).toEqual([0]);
	});
});
