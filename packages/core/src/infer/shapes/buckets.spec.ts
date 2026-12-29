import { describe, expect, it } from 'vitest';
import {
	bucketDateRange,
	bucketKey,
	bucketLabel,
	DATE_BUCKETS,
	periodKey,
	periodsBetween,
	periodSpan,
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
	it('names periods of the first century, as .NET writes a date never set', () => {
		const unset = at('0001-01-01T00:00:00Z');
		for (const [bucket, key, label] of [
			['day', '0001-01-01', 'Jan 1, 1'],
			['week', '0001-W01', 'Week 1, 1'],
			['month', '0001-01', 'Jan 1'],
			['quarter', '0001-Q1', 'Q1 1'],
			['year', '0001', '1']
		] as const) {
			expect(bucketKey(unset, bucket, 'UTC')).toBe(key);
			expect(bucketLabel(key, bucket, 'en-US')).toBe(label);
			expect(bucketDateRange(key, bucket)?.from).toBe('0001-01-01');
		}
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
			Date.UTC(2026, 0, 1),
			Date.UTC(2026, 0, 1 + days)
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
		const g = groupRows(rows, 'createdAt', [], () => ({}), {
			key: (v) => {
				const d = toDate(v);
				return d && bucketKey(d, 'month', 'UTC');
			},
			label: (k) => bucketLabel(k, 'month', 'en-US'),
			none: 'No date'
		});
		expect(
			g.rows.map((r) => [r.cells.createdAt, r.cells[GROUP_COUNT]])
		).toEqual([
			['Jan 2026', 1],
			['Mar 2026', 2],
			['No date', 1]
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

describe('periodSpan', () => {
	it.each([
		['2026-03-15T23:30Z', 'day', '2026-03-15', '2026-03-16'],
		// A Thursday of the week that begins the ISO year 2026.
		['2026-01-01T12:00Z', 'week', '2025-12-29', '2026-01-05'],
		['2026-01-04T12:00Z', 'week', '2025-12-29', '2026-01-05'],
		['2024-02-29T00:00Z', 'month', '2024-02-01', '2024-03-01'],
		['2026-12-31T00:00Z', 'quarter', '2026-10-01', '2027-01-01'],
		['2026-12-31T00:00Z', 'year', '2026-01-01', '2027-01-01'],
		['0001-05-05T00:00Z', 'year', '0001-01-01', '0002-01-01']
	] as const)('%s by %s spans %s to %s', (iso, bucket, from, to) => {
		expect(periodSpan(at(iso).getTime(), bucket)).toEqual({
			from: Date.parse(from),
			to: Date.parse(to)
		});
	});
	it('covers what periodKey names alike, and no more', () => {
		for (const bucket of DATE_BUCKETS) {
			const time = at('2027-01-02T08:00Z').getTime();
			const { from, to } = periodSpan(time, bucket);
			const key = periodKey(time, bucket);
			expect([from, to - 1].map((t) => periodKey(t, bucket))).toEqual([
				key,
				key
			]);
			for (const outside of [from - 1, to])
				expect(periodKey(outside, bucket)).not.toBe(key);
		}
	});
});

describe('periodsBetween', () => {
	it.each([
		['2026-02-27', '2026-03-02', 'day', 3],
		['2025-12-29', '2026-01-12', 'week', 2],
		['2025-11-01', '2026-02-01', 'month', 3],
		['2025-10-01', '2026-04-01', 'quarter', 2],
		['1970-01-01', '2026-01-01', 'year', 56],
		['2026-01-01', '2026-01-01', 'month', 0]
	] as const)('%s to %s by %s is %i', (a, b, bucket, n) => {
		expect(periodsBetween(Date.parse(a), Date.parse(b), bucket)).toBe(n);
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
