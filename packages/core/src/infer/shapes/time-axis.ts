/**
 * An axis of time under a chart whose marks sit where their time is: a scatter's dots at their moments, a
 * line's points at the start of their periods. Says where its ticks go, on calendar boundaries, and their
 * labels, named as a chart's periods are (buckets.ts). Positions are times on the clock the cells show, read in UTC (`shownTimes`).
 */
import { dateFormat } from '../../i18n/intl';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../values/time-units';
import { utcDay } from '../values/wall-time';
import { bucketLabel, periodKey, type DateBucket } from './buckets';

/** Holds a tick: where it sits, and its label. */
export interface TimeTick {
	at: number;
	label: string;
	/** Says at which end of the axis the label goes, where centered on its tick it would run off. */
	pulled?: 'start' | 'end';
}

/** Holds a step between ticks. */
interface Step {
	unit: 'ms' | DateBucket;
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

/**
 * Lists the steps between the ticks of an axis of periods: none finer than the period, which would name
 * days between a line's months, and weeks and quarters counted as such.
 */
const PERIOD_STEPS: Record<DateBucket, Step[]> = {
	day: stepsFrom('day'),
	week: [...steps('week', [1, 2, 4]), ...stepsFrom('month')],
	month: stepsFrom('month'),
	quarter: [...steps('quarter', [1, 2]), ...stepsFrom('year')],
	year: stepsFrom('year')
};

/** Lists the steps from the finest one of `unit` on. */
function stepsFrom(unit: Step['unit']): Step[] {
	return STEPS.slice(STEPS.findIndex((s) => s.unit === unit));
}

/** Holds each unit's length, for months, quarters and years about. */
const UNIT_MS = {
	ms: 1,
	day: DAY_MS,
	week: 7 * DAY_MS,
	month: 30 * DAY_MS,
	quarter: 91 * DAY_MS,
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
	if (unit === 'ms' || unit === 'day' || unit === 'week') {
		const step = every * UNIT_MS[unit];
		// Every second week is no boundary of the calendar: they count from the first.
		const origin = { ms: 0, day: MONDAY, week: min }[unit];
		const first = Math.ceil((min - origin) / step) * step + origin;
		for (let at = first; at <= max; at += step) out.push(at);
		return out;
	}
	const months = every * { month: 1, quarter: 3, year: 12 }[unit];
	const from = new Date(min);
	const month = from.getUTCFullYear() * 12 + from.getUTCMonth();
	for (let m = Math.floor(month / months) * months; ; m += months) {
		const at = utcDay(Math.floor(m / 12), (m % 12) + 1, 1);
		if (at > max) return out;
		if (at >= min) out.push(at);
	}
}

/** Names a tick by its step: its day, month or year; within a day its time, and midnight by its day. */
function labelOf({ unit, every }: Step, at: number, locale?: string): string {
	const midnight = at % DAY_MS === 0 ? 'day' : undefined;
	const bucket = unit === 'ms' ? midnight : unit;
	if (bucket) return bucketLabel(periodKey(at, bucket), bucket, locale);
	return dateFormat(locale, {
		hour: 'numeric',
		minute: '2-digit',
		...(every < MINUTE_MS && { second: '2-digit' }),
		...(every < 1000 && { fractionalSecondDigits: 3 as const }),
		timeZone: 'UTC'
	}).format(at);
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
 *
 * With `period`, the times are where such periods start: the axis ends at the first and the last, no tick
 * falls inside a period, and a label that would run off an end is pulled in, so the ends keep theirs.
 */
export function timeAxis(
	lo: number,
	hi: number,
	width: number,
	widthOf: (label: string) => number,
	locale?: string,
	period?: DateBucket
): TimeAxis {
	const pad = period && hi > lo ? 0 : (hi - lo) * 0.02 || HOUR_MS;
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
			const wide = widthOf(label);
			const centered = place(at) - wide / 2;
			const left = Math.min(Math.max(centered, 0), width - wide);
			if (left < 0 || (left !== centered && !period)) continue;
			if (left < end + LABEL_SPACE) return [];
			end = left + wide;
			ticks.push({
				at,
				label,
				...(left !== centered && {
					pulled: left > centered ? ('start' as const) : ('end' as const)
				})
			});
		}
		return ticks;
	};
	let ticks: TimeTick[] = [];
	for (const step of period ? PERIOD_STEPS[period] : STEPS) {
		const found = ticksAt(step);
		if (found.length > ticks.length) ticks = found;
		if (ticks.length > 1) break;
	}
	const day = dateFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
	return {
		min,
		max,
		ticks,
		...(!period
			&& ticks.every((t) => t.at % DAY_MS !== 0) && {
				days: day.formatRange(lo, hi)
			})
	};
}
