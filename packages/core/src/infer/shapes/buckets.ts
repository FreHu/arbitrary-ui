/**
 * Grouping dates by calendar period. Grouping by exact timestamp gives one group per row, so a
 * date column groups by day, ISO week, month, quarter or year, picked from the dates' span.
 * Keys sort in time order as plain strings (`2026-03`, `2026-W11`, `2026-Q1`).
 */
import { t } from '../../i18n/language.svelte';
import { extent, twoDigits } from '../guards';
import { DAY_MS } from '../values/time-units';
import { utcDay, wallTime } from '../values/wall-time';
import { dateFormat } from '../../i18n/intl';

export type DateBucket = 'day' | 'week' | 'month' | 'quarter' | 'year';
export const DATE_BUCKETS: readonly DateBucket[] = [
	'day',
	'week',
	'month',
	'quarter',
	'year'
];

/** Picks the period that gives a handful to a few dozen groups over this span of times, in ms. */
export function pickBucket(times: number[]): DateBucket {
	if (times.length < 2) return 'day';
	const { min, max } = extent(times)!;
	const days = (max - min) / DAY_MS;
	if (days <= 45) return 'day';
	if (days <= 26 * 7) return 'week';
	if (days <= 4 * 366) return 'month';
	if (days <= 12 * 366) return 'quarter';
	return 'year';
}

/** Holds a moment's weekday, 1 for Monday to 7 for Sunday as ISO 8601 numbers them, and its hour, 0–23. */
export interface WeekHour {
	weekday: number;
	hour: number;
}

/** Returns the weekday and hour on the clock of `d` where the reader is (or in `timeZone`). */
export function weekHourIn(d: Date, timeZone?: string): WeekHour {
	const wall = new Date(wallTime(d.getTime(), timeZone));
	return { weekday: wall.getUTCDay() || 7, hour: wall.getUTCHours() };
}

/** Computes the ISO 8601 week: weeks start on Monday, week 1 holds the year's first Thursday. */
function isoWeek(
	y: number,
	m: number,
	d: number
): { year: number; week: number } {
	const t = new Date(utcDay(y, m, d));
	const weekday = t.getUTCDay() || 7;
	t.setUTCDate(t.getUTCDate() + 4 - weekday);
	const start = utcDay(t.getUTCFullYear(), 1, 1);
	return {
		year: t.getUTCFullYear(),
		week: Math.ceil(((t.getTime() - start) / DAY_MS + 1) / 7)
	};
}

const fourDigits = (y: number) => String(y).padStart(4, '0');

/** Holds the names of the periods asked for so far, by day: a column of a million dates has few days. */
const periods: Record<DateBucket, Map<number, string>> = {
	day: new Map(),
	week: new Map(),
	month: new Map(),
	quarter: new Map(),
	year: new Map()
};

/** Names the period a time falls in, on the clock it is read on (see shownTimes, wallTime). */
export function periodKey(wall: number, bucket: DateBucket): string {
	const day = Math.floor(wall / DAY_MS);
	const known = periods[bucket];
	let key = known.get(day);
	if (key === undefined)
		known.set(day, (key = periodOf(new Date(wall), bucket)));
	return key;
}

/** Names the period a time read in UTC falls in. */
function periodOf(at: Date, bucket: DateBucket): string {
	const y = at.getUTCFullYear();
	const m = at.getUTCMonth() + 1;
	switch (bucket) {
		case 'day':
			return `${fourDigits(y)}-${twoDigits(m)}-${twoDigits(at.getUTCDate())}`;
		case 'week': {
			const w = isoWeek(y, m, at.getUTCDate());
			return `${fourDigits(w.year)}-W${twoDigits(w.week)}`;
		}
		case 'month':
			return `${fourDigits(y)}-${twoDigits(m)}`;
		case 'quarter':
			return `${fourDigits(y)}-Q${Math.ceil(m / 3)}`;
		case 'year':
			return fourDigits(y);
	}
}

/** Holds where a period starts and where the next one does, on the clock its dates are read on. */
export interface PeriodSpan {
	from: number;
	to: number;
}

/** Finds the period a time falls in (periodKey names it). */
export function periodSpan(wall: number, bucket: DateBucket): PeriodSpan {
	const day = Math.floor(wall / DAY_MS) * DAY_MS;
	if (bucket === 'day') return { from: day, to: day + DAY_MS };
	const at = new Date(day);
	if (bucket === 'week') {
		const from = day - ((at.getUTCDay() || 7) - 1) * DAY_MS;
		return { from, to: from + 7 * DAY_MS };
	}
	const months = { month: 1, quarter: 3, year: 12 }[bucket];
	const y = at.getUTCFullYear();
	const first = Math.floor(at.getUTCMonth() / months) * months + 1;
	return { from: utcDay(y, first, 1), to: utcDay(y, first + months, 1) };
}

/** Counts the periods from the one that starts at `a` to the one that starts at `b` (periodSpan): 1 for the next. */
export function periodsBetween(
	a: number,
	b: number,
	bucket: DateBucket
): number {
	if (bucket === 'day' || bucket === 'week')
		return Math.round((b - a) / (bucket === 'day' ? DAY_MS : 7 * DAY_MS));
	const monthOf = (time: number) => {
		const at = new Date(time);
		return at.getUTCFullYear() * 12 + at.getUTCMonth();
	};
	return (monthOf(b) - monthOf(a)) / { month: 1, quarter: 3, year: 12 }[bucket];
}

/** Names the period a moment falls in where the reader is (or in `timeZone`). */
export const bucketKey = (
	d: Date,
	bucket: DateBucket,
	timeZone?: string
): string => periodKey(wallTime(d.getTime(), timeZone), bucket);

/**
 * Writes a date filter's bound in the reader's language: `2026-11-24` as "Nov 24, 2026", a bound with a
 * time (`2026-11-24T08:10`, on the reader's clock) with its time too.
 */
export function momentLabel(bound: string, locale?: string): string {
	if (bound.length <= 10) return bucketLabel(bound, 'day', locale);
	return dateFormat(locale, {
		dateStyle: 'medium',
		timeStyle: bound.length > 16 ? 'medium' : 'short',
		timeZone: 'UTC'
	}).format(new Date(`${bound}Z`));
}

/** Turns `2026-03` into "Mar 2026" and `2026-W11` into "Week 11, 2026", in the reader's language. */
export function bucketLabel(
	key: string,
	bucket: DateBucket,
	locale?: string
): string {
	const [year, rest, day] = key.split('-');
	const y = String(Number(year));
	switch (bucket) {
		case 'day':
			return dateFormat(locale, {
				dateStyle: 'medium',
				timeZone: 'UTC'
			}).format(utcDay(Number(y), Number(rest), Number(day)));
		case 'week':
			return t('value.week', { week: Number(rest.slice(1)), year: y });
		case 'month':
			return dateFormat(locale, {
				month: 'short',
				year: 'numeric',
				timeZone: 'UTC'
			}).format(utcDay(Number(y), Number(rest), 1));
		case 'quarter':
			return t('group.quarterOfYear', {
				quarter: Number(rest.slice(1)),
				year: y
			});
		case 'year':
			return y;
	}
}

/** Returns the inclusive `yyyy-mm-dd` range for a key from `bucketKey`, or `undefined` when empty. */
export function bucketDateRange(
	key: string,
	bucket: DateBucket
): { from: string; to: string } | undefined {
	if (!key) return undefined;
	const [yText, rest] = key.split('-');
	const y = Number(yText);
	switch (bucket) {
		case 'day':
			return { from: key, to: key };
		case 'week': {
			const w = Number(rest.slice(1));
			const weekday = new Date(utcDay(y, 1, 4)).getUTCDay() || 7;
			const start = utcDay(y, 1, 4 - (weekday - 1) + (w - 1) * 7);
			return {
				from: periodKey(start, 'day'),
				to: periodKey(start + 6 * DAY_MS, 'day')
			};
		}
		case 'month': {
			const m = Number(rest);
			const last = new Date(utcDay(y, m + 1, 0)).getUTCDate();
			return { from: `${key}-01`, to: `${key}-${twoDigits(last)}` };
		}
		case 'quarter': {
			const q = Number(rest.slice(1));
			const m0 = (q - 1) * 3 + 1;
			const m1 = q * 3;
			const last = new Date(utcDay(y, m1 + 1, 0)).getUTCDate();
			return {
				from: `${yText}-${twoDigits(m0)}-01`,
				to: `${yText}-${twoDigits(m1)}-${twoDigits(last)}`
			};
		}
		case 'year':
			return { from: `${yText}-01-01`, to: `${yText}-12-31` };
	}
}
