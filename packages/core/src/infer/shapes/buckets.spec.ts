import { describe, expect, it } from 'vitest';
import {
	bucketDateRange,
	bucketKey,
	bucketLabel,
	calendar,
	dayNumber,
	pickBucket
} from './buckets';
import { GROUP_COUNT, groupRows } from '../table';
import { at, rowsOf } from '../infer-testing';
import { toDate } from '../values/dates';

describe('date buckets', () => {
	// Keys sort in time order; ISO weeks start on Monday; a moment falls on the reader's day.
	it.each([
		['2026-03-15T10:00:00Z', 'month', 'UTC', '2026-03'],
		['2026-03-15T10:00:00Z', 'quarter', 'UTC', '2026-Q1'],
		// 1 Jan 2027 is a Friday: still week 53 of 2026.
		['2027-01-01T12:00:00Z', 'week', 'UTC', '2026-W53'],
		['2026-01-05T12:00:00Z', 'week', 'UTC', '2026-W02'],
		['2026-03-15T23:30:00Z', 'day', 'UTC', '2026-03-15'],
		['2026-03-15T23:30:00Z', 'day', 'Europe/Prague', '2026-03-16']
	] as const)('%s by %s in %s → %s', (iso, bucket, zone, expected) => {
		expect(bucketKey(at(iso), bucket, zone)).toBe(expected);
	});
	it('reads the same day from the date’s getters as Intl does, in the reader’s zone and in UTC', () => {
		const local = new Intl.DateTimeFormat().resolvedOptions().timeZone;
		const formats = new Map(
			[local, 'UTC'].map((timeZone) => [
				timeZone,
				new Intl.DateTimeFormat('en-US', {
					timeZone,
					year: 'numeric',
					month: 'numeric',
					day: 'numeric'
				})
			])
		);
		const viaIntl = (d: Date, timeZone: string) => {
			const p = Object.fromEntries(
				formats
					.get(timeZone)!
					.formatToParts(d)
					.map((x) => [x.type, Number(x.value)])
			);
			return { y: p.year, m: p.month, d: p.day };
		};
		// Every 97 minutes over two years: across both DST changes, and each minute of the day
		// in turn, as 97 shares no factor with a day's 1440 minutes.
		const start = Date.UTC(2025, 0, 1);
		const wrong: string[] = [];
		for (let t = start; t < start + 2 * 366 * 86_400_000; t += 97 * 60_000) {
			const d = new Date(t);
			for (const [got, zone] of [
				[calendar(d), local],
				[calendar(d, local), local],
				[calendar(d, 'UTC'), 'UTC']
			] as const)
				if (JSON.stringify(got) !== JSON.stringify(viaIntl(d, zone)))
					wrong.push(`${d.toISOString()} in ${zone}`);
		}
		expect(wrong).toEqual([]);
	});
	it('counts days from 1970 in the zone asked for, before 1970 and in the first century too', () => {
		expect(dayNumber(at('1970-01-02T23:30:00Z'), 'UTC')).toBe(1);
		expect(dayNumber(at('1970-01-02T23:30:00Z'), 'Europe/Prague')).toBe(2);
		expect(dayNumber(at('1969-12-31T12:00:00Z'), 'UTC')).toBe(-1);
		const d = new Date(0);
		d.setUTCFullYear(50, 0, 1);
		expect(dayNumber(d, 'UTC')).toBe(d.getTime() / 86_400_000);
	});
	it.each([
		['2026-03', 'month', 'Mar 2026'],
		['2026-W11', 'week', 'Week 11, 2026'],
		['2026-Q1', 'quarter', 'Q1 2026']
	] as const)('label of %s (%s) is %s', (key, bucket, expected) => {
		expect(bucketLabel(key, bucket, 'en-US')).toBe(expected);
	});
	it('the span picks the period', () => {
		const span = (days: number) => [
			at('2026-01-01'),
			new Date(Date.UTC(2026, 0, 1 + days))
		];
		expect(pickBucket(span(20))).toBe('day');
		expect(pickBucket(span(100))).toBe('week');
		expect(pickBucket(span(280))).toBe('month');
		expect(pickBucket(span(3000))).toBe('quarter');
		expect(pickBucket(span(6000))).toBe('year');
	});
	it('grouping by period: time order, labeled, no date last', () => {
		const rows = rowsOf(
			['2026-03-02', '2026-01-09', null, '2026-03-20'].map((createdAt) => ({
				createdAt
			}))
		);
		const g = groupRows(rows, 'createdAt', [], {
			key: (v) => {
				const d = toDate(v);
				return d && bucketKey(d, 'month', 'UTC');
			},
			label: (k) => bucketLabel(k, 'month', 'en-US')
		});
		expect(
			g.rows.map((r) => [r.cells.createdAt, r.cells[GROUP_COUNT]])
		).toEqual([
			['Jan 2026', 1],
			['Mar 2026', 2],
			[null, 1]
		]);
	});
});

describe('labels in a locale with another default calendar', () => {
	it('month and day labels carry the year their key does', () => {
		expect(bucketLabel('2024-03', 'month', 'th-TH')).toContain('2024');
		expect(bucketLabel('2024-03-01', 'day', 'th-TH')).toContain('2024');
		expect(bucketLabel('2024-03', 'month', 'fa-IR')).toMatch(/2024|۲۰۲۴/);
	});
});

describe('bucketDateRange', () => {
	it.each([
		['2026-03-15', 'day', { from: '2026-03-15', to: '2026-03-15' }],
		['2026-W01', 'week', { from: '2025-12-29', to: '2026-01-04' }],
		['2026-W53', 'week', { from: '2026-12-28', to: '2027-01-03' }],
		['2024-02', 'month', { from: '2024-02-01', to: '2024-02-29' }],
		['2026-Q2', 'quarter', { from: '2026-04-01', to: '2026-06-30' }],
		['2026', 'year', { from: '2026-01-01', to: '2026-12-31' }],
		['', 'month', undefined]
	] as const)('%s (%s) → %o', (key, bucket, expected) => {
		expect(bucketDateRange(key, bucket)).toEqual(expected);
	});
});
