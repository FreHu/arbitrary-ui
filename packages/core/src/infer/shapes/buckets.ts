/**
 * Grouping dates by calendar period. Grouping by exact timestamp gives one group per row, so a
 * date column groups by day, ISO week, month, quarter or year, picked from the dates' span.
 * Keys sort in time order as plain strings (`2026-03`, `2026-W11`, `2026-Q1`).
 */
import { t } from '../../i18n/language.svelte';
import { extent, twoDigits } from '../guards';
import { DAY_MS } from '../values/time-units';
import { dateFormat } from '../../i18n/intl';

export type DateBucket = 'day' | 'week' | 'month' | 'quarter' | 'year';
export const DATE_BUCKETS: readonly DateBucket[] = [
	'day',
	'week',
	'month',
	'quarter',
	'year'
];

/** Picks the period that gives a handful to a few dozen groups over this span of dates. */
export function pickBucket(dates: Date[]): DateBucket {
	if (dates.length < 2) return 'day';
	const { min, max } = extent(dates.map((d) => d.getTime()))!;
	const days = (max - min) / DAY_MS;
	if (days <= 45) return 'day';
	if (days <= 26 * 7) return 'week';
	if (days <= 4 * 366) return 'month';
	if (days <= 12 * 366) return 'quarter';
	return 'year';
}

/** Names the zone the browser runs in: its dates' own getters read the calendar there. */
const LOCAL_ZONE = new Intl.DateTimeFormat().resolvedOptions().timeZone;
const UTC_ZONES = new Set(['UTC', 'Etc/UTC', 'GMT', 'Etc/GMT']);

/**
 * Returns the calendar year, month and day of `d` where the reader is (or in `timeZone`). The
 * reader's zone and UTC come from the date's own getters; another zone goes through Intl, which
 * is about a hundred times slower: a column of a million dates takes 1.4 s that way.
 */
export function calendar(d: Date, timeZone?: string) {
	if (timeZone === undefined || timeZone === LOCAL_ZONE)
		return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
	if (UTC_ZONES.has(timeZone))
		return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
	const f = dateFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: 'numeric',
		day: 'numeric'
	});
	const p = Object.fromEntries(
		f.formatToParts(d).map((x) => [x.type, x.value])
	);
	return {
		y: Number(p.year),
		m: Number(p.month),
		d: Number(p.day)
	};
}

/** Holds a moment's weekday, 1 for Monday to 7 for Sunday as ISO 8601 numbers them, and its hour, 0–23. */
export interface WeekHour {
	weekday: number;
	hour: number;
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Returns the weekday and hour on the clock of `d` where the reader is (or in `timeZone`), fast as `calendar`. */
export function weekHourIn(d: Date, timeZone?: string): WeekHour {
	if (timeZone === undefined || timeZone === LOCAL_ZONE)
		return { weekday: d.getDay() || 7, hour: d.getHours() };
	if (UTC_ZONES.has(timeZone))
		return { weekday: d.getUTCDay() || 7, hour: d.getUTCHours() };
	const p = Object.fromEntries(
		dateFormat('en-US', {
			timeZone,
			weekday: 'short',
			hour: 'numeric',
			hourCycle: 'h23'
		})
			.formatToParts(d)
			.map((x) => [x.type, x.value])
	);
	return {
		weekday: WEEKDAY_NAMES.indexOf(p.weekday) + 1,
		hour: Number(p.hour) % 24
	};
}

/**
 * Reads the clock where the reader is (or in `timeZone`) at `d`, as milliseconds since 1970 read in
 * UTC: 9:30 on Nov 24 there is `2026-11-24T09:30Z`. Counting in it, a bar of an hour holds that hour
 * on the wall, and `Math.floor(wall / DAY_MS)` is dayNumber.
 */
export function wallTime(d: Date, timeZone?: string): number {
	if (timeZone === undefined || timeZone === LOCAL_ZONE)
		return d.getTime() - d.getTimezoneOffset() * 60_000;
	if (UTC_ZONES.has(timeZone)) return d.getTime();
	const p = Object.fromEntries(
		dateFormat('en-US', {
			timeZone,
			hourCycle: 'h23',
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric',
			second: 'numeric'
		})
			.formatToParts(d)
			.map((x) => [x.type, x.value])
	);
	const t = new Date(0);
	// setUTCFullYear, not Date.UTC, which reads years 0–99 as 1900–1999.
	t.setUTCFullYear(Number(p.year), Number(p.month) - 1, Number(p.day));
	t.setUTCHours(Number(p.hour), Number(p.minute), Number(p.second));
	return t.getTime() + d.getUTCMilliseconds();
}

/** Counts the days from 1970-01-01 to the calendar day `d` falls on, where the reader is (or in `timeZone`). */
export function dayNumber(d: Date, timeZone?: string): number {
	const c = calendar(d, timeZone);
	const t = new Date(0);
	// setUTCFullYear, not Date.UTC, which reads years 0–99 as 1900–1999.
	t.setUTCFullYear(c.y, c.m - 1, c.d);
	return t.getTime() / DAY_MS;
}

/** Computes the ISO 8601 week: weeks start on Monday, week 1 holds the year's first Thursday. */
function isoWeek(
	y: number,
	m: number,
	d: number
): { year: number; week: number } {
	const t = new Date(Date.UTC(y, m - 1, d));
	const weekday = t.getUTCDay() || 7;
	t.setUTCDate(t.getUTCDate() + 4 - weekday);
	const start = Date.UTC(t.getUTCFullYear(), 0, 1);
	return {
		year: t.getUTCFullYear(),
		week: Math.ceil(((t.getTime() - start) / DAY_MS + 1) / 7)
	};
}

export function bucketKey(
	d: Date,
	bucket: DateBucket,
	timeZone?: string
): string {
	const c = calendar(d, timeZone);
	switch (bucket) {
		case 'day':
			return `${c.y}-${twoDigits(c.m)}-${twoDigits(c.d)}`;
		case 'week': {
			const w = isoWeek(c.y, c.m, c.d);
			return `${w.year}-W${twoDigits(w.week)}`;
		}
		case 'month':
			return `${c.y}-${twoDigits(c.m)}`;
		case 'quarter':
			return `${c.y}-Q${Math.ceil(c.m / 3)}`;
		case 'year':
			return String(c.y);
	}
}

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
	const [y, rest] = key.split('-');
	switch (bucket) {
		case 'day':
			return dateFormat(locale, {
				dateStyle: 'medium',
				timeZone: 'UTC'
			}).format(new Date(`${key}T00:00:00Z`));
		case 'week':
			return t('value.week', { week: Number(rest.slice(1)), year: y });
		case 'month':
			return dateFormat(locale, {
				month: 'short',
				year: 'numeric',
				timeZone: 'UTC'
			}).format(new Date(Date.UTC(Number(y), Number(rest) - 1, 1)));
		case 'quarter':
			return t('group.quarterOfYear', {
				quarter: Number(rest.slice(1)),
				year: y
			});
		case 'year':
			return y;
	}
}

const isoDay = (d: Date) =>
	`${d.getUTCFullYear()}-${twoDigits(d.getUTCMonth() + 1)}-${twoDigits(d.getUTCDate())}`;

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
			const jan4 = new Date(Date.UTC(y, 0, 4));
			const weekday = jan4.getUTCDay() || 7;
			const start = new Date(Date.UTC(y, 0, 4 - (weekday - 1) + (w - 1) * 7));
			const end = new Date(start.getTime() + 6 * DAY_MS);
			return { from: isoDay(start), to: isoDay(end) };
		}
		case 'month': {
			const m = Number(rest);
			const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
			return { from: `${key}-01`, to: `${key}-${twoDigits(last)}` };
		}
		case 'quarter': {
			const q = Number(rest.slice(1));
			const m0 = (q - 1) * 3 + 1;
			const m1 = q * 3;
			const last = new Date(Date.UTC(y, m1, 0)).getUTCDate();
			return {
				from: `${yText}-${twoDigits(m0)}-01`,
				to: `${yText}-${twoDigits(m1)}-${twoDigits(last)}`
			};
		}
		case 'year':
			return { from: `${yText}-01-01`, to: `${yText}-12-31` };
	}
}
