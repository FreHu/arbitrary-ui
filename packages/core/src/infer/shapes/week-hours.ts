/**
 * Counting events by weekday and hour of day: when in the week a log's errors, a shop's orders or a
 * repository's commits happen. A timestamp written with its date and time (ISO 8601) is counted on
 * the clock it was written in, so an offset keeps each event in its own time zone and a time
 * without one counts as written, as its cell shows it. A moment written as a number (epoch seconds or
 * milliseconds) or `/Date(ms)/` has no clock of its own: it counts in the zone the dates are shown in.
 */
import { ISO_DATE, msDateMoment } from '../values/date-text';
import { toDate } from '../values/dates';
import { weekHourIn, type WeekHour } from './buckets';

export type { WeekHour };

export const WEEKDAYS = 7;
export const HOURS = 24;

/**
 * Holds the working week the grid outlines: Monday to Friday, 9:00 to 17:00. The app reads no week
 * from the reader's locale, so it is the same for every reader.
 */
export const WORKING_WEEK = {
	firstDay: 1,
	lastDay: 5,
	fromHour: 9,
	toHour: 17
} as const;

/** Matches the date and hour an ISO 8601 date-time is written with. */
const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):/;

/**
 * Finds the weekday and hour a timestamp happened at, on its own clock where it is written with
 * one (see the module's comment), else in `timeZone`. Undefined for a day without a time, a month,
 * and anything not a moment.
 */
export function weekHourOf(
	v: unknown,
	timeZone?: string
): WeekHour | undefined {
	if (typeof v === 'string') {
		if (ISO_DATE.test(v)) {
			const m = WALL_CLOCK.exec(v);
			if (!m || !toDate(v)) return undefined;
			const hour = Number(m[4]);
			// 24:00 is the next day's midnight, which no hour of this grid holds.
			if (hour >= HOURS) return undefined;
			const day = new Date(0);
			day.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
			// February 30 names no day: Date would roll it into March.
			if (day.getUTCDate() !== Number(m[3])) return undefined;
			return { weekday: day.getUTCDay() || 7, hour };
		}
		const ms = msDateMoment(v);
		return ms === undefined ? undefined : weekHourIn(new Date(ms), timeZone);
	}
	if (typeof v !== 'number') return undefined;
	const d = toDate(v);
	return d && weekHourIn(d, timeZone);
}

/** Matches a day written without a time, as ISO 8601 writes it. */
const DAY_ALONE = /^\d{4}-\d{2}-\d{2}$/;

/** Finds the weekday (1 Monday to 7 Sunday) of a day written without a time; undefined for anything else. */
export function weekdayOfDay(v: unknown): number | undefined {
	return typeof v === 'string' && DAY_ALONE.test(v)
		? weekHourOf(`${v}T00:00`)?.weekday
		: undefined;
}

/** Holds the counts of a week's hours: a row per weekday from Monday, a column per hour from midnight. */
export interface WeekHourCounts {
	grid: number[][];
	/** Counts the values that named no time: empty cells, days alone, text. */
	untimed: number;
}

/** Counts `values` into the weekday × hour grid (weekHourOf). */
export function weekHourCounts(
	values: Iterable<unknown>,
	timeZone?: string
): WeekHourCounts {
	const grid = Array.from({ length: WEEKDAYS }, () =>
		new Array<number>(HOURS).fill(0)
	);
	let untimed = 0;
	for (const v of values) {
		const at = weekHourOf(v, timeZone);
		if (at) grid[at.weekday - 1][at.hour]++;
		else untimed++;
	}
	return { grid, untimed };
}

/** Tells whether any of `values` names a time of day: a column of days alone has no hours to count. */
export function holdsTimes(
	values: Iterable<unknown>,
	timeZone?: string
): boolean {
	for (const v of values) if (weekHourOf(v, timeZone)) return true;
	return false;
}
