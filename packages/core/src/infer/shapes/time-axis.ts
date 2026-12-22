/**
 * An axis of time under a chart whose marks sit at their own moments (a scatter's dots), not one per
 * period: where its ticks go, on calendar boundaries, and their labels, named as a chart's periods are
 * (buckets.ts). Positions are times on the clock the cells show, read in UTC (`wallTime`).
 */
import { dateFormat } from '../../i18n/intl';
import type { FieldOptions } from '../aui';
import { formatValue, type FormatOptions } from '../values';
import { toDate } from '../values/dates';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../values/time-units';
import { bucketKey, bucketLabel, wallTime } from './buckets';

/**
 * Reads a cell of column `key` as the time it shows, in ms on that clock (see `wallTime`): a time with
 * no zone and a day alone as written, any other moment in the zone dates are shown in. Undefined for
 * a cell that shows no date.
 */
export function shownTime(
	key: string,
	v: unknown,
	parent: unknown,
	format: FormatOptions,
	fieldOptions?: FieldOptions
): number | undefined {
	if (typeof v !== 'string' && typeof v !== 'number') return undefined;
	const shown = formatValue(key, v, parent, format, fieldOptions);
	if (shown.kind !== 'date') return undefined;
	// A month or a week names no moment: it sits at its first day.
	return shown.moment
		? wallTime(new Date(shown.moment.ms), shown.moment.zone)
		: toDate(v)?.getTime();
}

/** Holds a tick: where it sits, and its label. */
export interface TimeTick {
	at: number;
	label: string;
}

/** Holds a step between ticks. */
interface Step {
	unit: 'ms' | 'day' | 'month' | 'year';
	every: number;
}

const steps = (unit: Step['unit'], every: number[], times = 1): Step[] =>
	every.map((n) => ({ unit, every: n * times }));

/** Lists the steps between ticks, finest first. */
const STEPS: Step[] = [
	...steps('ms', [1, 2, 5, 10, 20, 50, 100, 200, 500]),
	...steps('ms', [1, 2, 5, 10, 15, 30], 1000),
	...steps('ms', [1, 2, 5, 10, 15, 30], MINUTE_MS),
	...steps('ms', [1, 2, 3, 6, 12], HOUR_MS),
	...steps('day', [1, 2, 7, 14]),
	...steps('month', [1, 3, 6]),
	...steps('year', [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000])
];

/** Holds each unit's length, for months and years about. */
const UNIT_MS = {
	ms: 1,
	day: DAY_MS,
	month: 30 * DAY_MS,
	year: 365 * DAY_MS
};

/** Holds the most ticks an axis gets, however wide: as many labels as a line chart shows. */
const MAX_TICKS = 8;
/** Holds the least space between two labels, in pixels. */
const LABEL_SPACE = 12;
/** Holds the first Monday after 1970-01-01, a Thursday: steps of seven days land on Mondays. */
const MONDAY = 4 * DAY_MS;

/** Lists the moments a step falls on from `min` to `max`. */
function momentsOf({ unit, every }: Step, min: number, max: number): number[] {
	const out: number[] = [];
	if (unit === 'ms' || unit === 'day') {
		const step = every * UNIT_MS[unit];
		const origin = unit === 'day' ? MONDAY : 0;
		const first = Math.ceil((min - origin) / step) * step + origin;
		for (let at = first; at <= max; at += step) out.push(at);
		return out;
	}
	const months = unit === 'year' ? every * 12 : every;
	const from = new Date(min);
	const month = from.getUTCFullYear() * 12 + from.getUTCMonth();
	for (let m = Math.floor(month / months) * months; ; m += months) {
		// setUTCFullYear, not Date.UTC, which reads years 0–99 as 1900–1999.
		const at = new Date(0).setUTCFullYear(Math.floor(m / 12), m % 12, 1);
		if (at > max) return out;
		if (at >= min) out.push(at);
	}
}

/** Names a tick by its step: its day, month or year; within a day its time, and midnight by its day. */
function labelOf({ unit, every }: Step, at: number, locale?: string): string {
	const d = new Date(at);
	const midnight = at % DAY_MS === 0 ? 'day' : undefined;
	const bucket = unit === 'ms' ? midnight : unit;
	if (bucket) return bucketLabel(bucketKey(d, bucket, 'UTC'), bucket, locale);
	return dateFormat(locale, {
		hour: 'numeric',
		minute: '2-digit',
		...(every < MINUTE_MS && { second: '2-digit' }),
		...(every < 1000 && { fractionalSecondDigits: 3 as const }),
		timeZone: 'UTC'
	}).format(d);
}

/** Holds an axis of time: its ends and its ticks. */
export interface TimeAxis {
	min: number;
	max: number;
	ticks: TimeTick[];
	/** Names the day, or days, the axis is in: set where its ticks name times alone. */
	days?: string;
}

/**
 * Builds the axis over times from `lo` to `hi`, `width` pixels wide: its ends a little outside them,
 * and ticks on calendar boundaries at the finest step whose labels, `widthOf` wide each, keep clear
 * of each other. A label that would run off either end is left out.
 */
export function timeAxis(
	lo: number,
	hi: number,
	width: number,
	widthOf: (label: string) => number,
	locale?: string
): TimeAxis {
	const pad = (hi - lo) * 0.02 || HOUR_MS;
	const min = lo - pad;
	const max = hi + pad;
	const place = (at: number) => ((at - min) / (max - min)) * width;
	/** Lists a step's ticks; none where they are too many, or their labels run into each other. */
	const ticksAt = (step: Step): TimeTick[] => {
		if ((max - min) / (step.every * UNIT_MS[step.unit]) > MAX_TICKS + 1)
			return [];
		const ticks: TimeTick[] = [];
		let end = -Infinity;
		for (const at of momentsOf(step, min, max)) {
			const label = labelOf(step, at, locale);
			const half = widthOf(label) / 2;
			if (place(at) < half || place(at) + half > width) continue;
			if (place(at) - half < end + LABEL_SPACE) return [];
			end = place(at) + half;
			ticks.push({ at, label });
		}
		return ticks;
	};
	let ticks: TimeTick[] = [];
	for (const step of STEPS) {
		const found = ticksAt(step);
		if (found.length > ticks.length) ticks = found;
		if (ticks.length > 1) break;
	}
	const day = dateFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
	return {
		min,
		max,
		ticks,
		...(ticks.every((t) => t.at % DAY_MS !== 0) && {
			days: day.formatRange(lo, hi)
		})
	};
}
