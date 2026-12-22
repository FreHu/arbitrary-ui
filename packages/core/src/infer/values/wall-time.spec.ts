import { describe, expect, it } from 'vitest';
import { utcDay, wallTime } from './wall-time';

const clock = (iso: string, zone?: string) =>
	new Date(wallTime(Date.parse(iso), zone)).toISOString().slice(0, 19);

describe('wallTime', () => {
	it('reads the same clock as Intl does, across daylight saving', () => {
		const local = new Intl.DateTimeFormat().resolvedOptions().timeZone;
		// Lord Howe's clock moves by half an hour, St John's sits on a half hour.
		const zones = [
			local,
			'UTC',
			'Europe/Prague',
			'America/New_York',
			'America/St_Johns',
			'Australia/Lord_Howe'
		];
		const wrong: string[] = [];
		for (const timeZone of zones) {
			const intl = new Intl.DateTimeFormat('sv-SE', {
				timeZone,
				dateStyle: 'short',
				timeStyle: 'medium'
			});
			// Every 97 minutes over two years: each minute of the day in turn, as 97 shares no factor
			// with a day's 1440 minutes.
			const start = Date.UTC(2025, 0, 1);
			for (let t = start; t < start + 2 * 366 * 86_400_000; t += 97 * 60_000) {
				const read = new Date(wallTime(t, timeZone)).toISOString();
				if (read.slice(0, 19).replace('T', ' ') !== intl.format(t))
					wrong.push(`${new Date(t).toISOString()} in ${timeZone}`);
			}
		}
		expect(wrong).toEqual([]);
	});

	it('reads the hours on both sides of a change of clocks', () => {
		expect(clock('2026-03-29T00:59:59Z', 'Europe/Prague')).toBe(
			'2026-03-29T01:59:59'
		);
		expect(clock('2026-03-29T01:00:00Z', 'Europe/Prague')).toBe(
			'2026-03-29T03:00:00'
		);
	});

	it('reads dates before 1970, in the first century and at the ends of what a Date holds', () => {
		expect(clock('1969-12-31T23:30:00Z', 'UTC')).toBe('1969-12-31T23:30:00');
		expect(clock('0050-06-01T12:00:00Z', 'UTC')).toBe('0050-06-01T12:00:00');
		// 1 BC, which ISO 8601 writes as the year 0.
		expect(clock('0001-01-01T00:00:00Z', 'America/New_York')).toBe(
			'0000-12-31T19:03:58'
		);
		for (const zone of ['Asia/Tokyo', 'America/New_York'])
			for (const ms of [8.64e15, -8.64e15])
				expect(new Date(wallTime(ms, zone)).getTime()).not.toBeNaN();
	});
});

describe('utcDay', () => {
	it('takes a year below 100 as written', () => {
		expect(new Date(utcDay(50, 1, 1)).toISOString()).toBe(
			'0050-01-01T00:00:00.000Z'
		);
	});
});
