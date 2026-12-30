// Counts what a column holds for the value distribution under its heading: shares of its values, or how its
// numbers or dates spread. The same rows as the column's filter menu (every other filter applied),
// so the two give the same numbers; what the column's own filter drops is counted apart.
import { MAX_SERIES } from './shapes/bars';
import type { FieldOptions } from './aui';
import { shownTimes } from './values/shown-time';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './values/time-units';
import { isEmpty, extent } from './guards';
import {
	isMostlyUnique,
	keyedBy,
	valueCounts,
	valueKey,
	type ValueCount
} from './filters';
import { columnType } from './column-type';
import { summarize, type Summary } from './summary';
import { firstSample } from './sample.svelte';
import type { Row } from './shape';
import {
	histogram,
	itemCount,
	rowNumber,
	type ColumnKind,
	type ValueText
} from './table';

/** Names the unit a column of dates is counted in: a bar holds whole ones. */
export type DateStep = 'day' | 'hour' | 'minute' | 'second';

/** Holds each date step's length in milliseconds. */
export const DATE_STEP_MS: Record<DateStep, number> = {
	day: DAY_MS,
	hour: HOUR_MS,
	minute: MINUTE_MS,
	second: 1000
};

/**
 * Gives the last moment a bar of dates holds, to the precision its labels and filters name: the day
 * before the next edge for days, its last minute for hours and minutes (9:00 – 9:59), its last
 * second for seconds.
 */
export const lastInBar = (nextEdge: number, step: DateStep = 'day') =>
	nextEdge - PRECISION_MS[step];

/** Holds the precision each step's labels and filters name a moment to: a day, a minute, a second. */
const PRECISION_MS: Record<DateStep, number> = {
	day: DAY_MS,
	hour: MINUTE_MS,
	minute: MINUTE_MS,
	second: 1000
};

/** Holds how much of an ISO time each step's bounds keep: `2026-11-24`, `…T08:10`, `…T08:10:05`. */
const BOUND_LENGTH: Record<DateStep, number> = {
	day: 10,
	hour: 16,
	minute: 16,
	second: 19
};

/**
 * Picks the unit a span of dates is counted in, so the bars show its shape: days over two days or
 * more, hours over three hours, minutes over three minutes, seconds below. A morning of requests in days
 * would be one bar.
 */
export function dateStep(spanMs: number): DateStep {
	if (spanMs >= 2 * DAY_MS) return 'day';
	if (spanMs >= 3 * HOUR_MS) return 'hour';
	if (spanMs >= 3 * MINUTE_MS) return 'minute';
	return 'second';
}

/** Holds one value's share: how many rows hold it, and how many of them the column's filter keeps. */
export interface DistributionShare extends ValueCount {
	kept: number;
}

export type ValueDistribution =
	| {
			kind: 'shares';
			/** Lists the values with a color of their own, most common first. */
			shares: DistributionShare[];
			/** Holds the values folded into one neutral segment, most common first, and their rows. */
			rest?: { folded: DistributionShare[]; count: number; kept: number };
			total: number;
	  }
	| {
			kind: 'bins';
			/**
			 * Holds the bins' edges: bin `i` runs from `edges[i]` to `edges[i + 1]`. For dates, each edge is
			 * a time on the clock its cells show (shownTimes), whole `step`s: read it back in UTC.
			 */
			edges: number[];
			/** Names the unit a column of dates is counted in; undefined for amounts. */
			step?: DateStep;
			counts: number[];
			kept: number[];
			/** Marks edges that are times in ms, not amounts. */
			dates: boolean;
			/** Marks whole numbers in whole-number bins: bin `i` holds `edges[i]` to `edges[i + 1] - 1`. */
			discrete: boolean;
			/**
			 * Sums up the same rows the bars count: what hovering the value distribution says (median, spread).
			 * Dates as times on the clock their cells show (shownTimes), as the edges.
			 */
			summary: Summary;
	  };

/** Sets how many bars a column of numbers or dates gets at most: the value distribution is a column wide. */
const MAX_BINS = 24;

/**
 * Counts column `c` over `pool`, the rows every other filter leaves. `keeps` tells whether the
 * column's own filter keeps a row; without one, every row is kept. Returns undefined where a value distribution
 * would say nothing: no rows, a column of identifiers, or rows left that each hold their own value.
 * `all` holds every row of the table: a column is judged an identifier by them (its first rows, in
 * a big table), whatever the filters leave. Dates are counted on the clock their cells show, in whole
 * days, hours, minutes or seconds as their span calls for (dateStep).
 */
export function valueDistribution(
	pool: Row[],
	c: string,
	kind: ColumnKind,
	o: {
		keeps?: (r: Row) => boolean;
		locale?: string;
		timeZone?: string;
		/** Holds the column's options, which can say how its dates are written. */
		options?: FieldOptions;
		all?: Row[];
	} = {}
): ValueDistribution | undefined {
	if (!pool.length) return undefined;
	const { keeps, locale, timeZone, options, all = pool } = o;
	const kept = keeps ?? (() => true);
	if (kind === 'measure' || kind === 'date') {
		const dates = kind === 'date';
		const timeOf = dates ? shownTimes(c, { timeZone }, options) : undefined;
		const numberOf = rowNumber(c, columnType(all, c, options).reads);
		const read = (r: Row) => (timeOf ? timeOf(r.cells[c]) : numberOf(r));
		const values = pool.flatMap((r) => {
			const n = read(r);
			return n === undefined || !Number.isFinite(n)
				? []
				: [{ n, kept: kept(r) }];
		});
		const span = extent(values.map((p) => p.n));
		const step = dates && span ? dateStep(span.max - span.min) : undefined;
		const unit = step ? DATE_STEP_MS[step] : 1;
		const points = step
			? values.map((p) => ({ ...p, n: Math.floor(p.n / unit) }))
			: values;
		const h = histogram(
			points.map((p) => p.n),
			MAX_BINS
		);
		// An empty cell is counted as one; NaN stands for one that holds something else.
		const summary = summarize(
			pool.map((r) => (isEmpty(r.cells[c]) ? null : (read(r) ?? NaN))),
			(n) => n as number
		);
		if (!h || !summary) return undefined;
		const keptCounts = new Array<number>(h.counts.length).fill(0);
		for (const p of points) if (p.kept) keptCounts[binOf(h.edges, p.n)]++;
		return {
			kind: 'bins',
			edges: step ? h.edges.map((d) => d * unit) : h.edges,
			...(step && { step }),
			counts: h.counts,
			kept: keptCounts,
			dates,
			discrete:
				!dates
				&& h.edges.every(Number.isInteger)
				&& points.every((p) => Number.isInteger(p.n)),
			summary
		};
	}
	const title = options?.title;
	if (identifiers(all, c, title, locale)) return undefined;
	// Lists of objects read "3 items": shares of those texts say only which sizes repeat.
	if (pool.some((r) => itemCount(r.cells[c]) !== undefined)) return undefined;
	const counts = valueCounts(pool, c, title, locale);
	// The rows left, each its own value: a value distribution of equal parts says no more than the rows.
	if (pool.length > 1 && counts.length === pool.length) return undefined;
	const keptOf = new Map<ValueText, number>();
	if (keeps)
		for (const r of pool) {
			if (!keeps(r)) continue;
			const k = valueKey(r.cells[c], title, locale);
			keptOf.set(k, (keptOf.get(k) ?? 0) + 1);
		}
	const shares = counts.map((v) => ({
		...v,
		kept: keeps ? (keptOf.get(v.key) ?? 0) : v.count
	}));
	const own = shares.length > MAX_SERIES ? MAX_SERIES - 1 : shares.length;
	const folded = shares.slice(own);
	return {
		kind: 'shares',
		shares: shares.slice(0, own),
		rest: folded.length
			? {
					folded,
					count: folded.reduce((n, s) => n + s.count, 0),
					kept: folded.reduce((n, s) => n + s.kept, 0)
				}
			: undefined,
		total: pool.length
	};
}

/** Names the day a date bar's edge stands for, `yyyy-mm-dd`: `edge - 1` is the day before it. */
export const edgeDay = (edge: number) =>
	new Date(edge).toISOString().slice(0, 10);

/**
 * Names the moment a date bar's edge stands for, to its step: `yyyy-mm-dd` for days,
 * `yyyy-mm-ddThh:mm` for hours and minutes, with `:ss` for seconds. A date filter reads them.
 */
export const edgeMoment = (edge: number, step: DateStep = 'day') =>
	new Date(edge).toISOString().slice(0, BOUND_LENGTH[step]);

/** Remembers each table's distinct values per column: counted once, not on every filter change. */
const distinct = new WeakMap<Row[], Map<string, number>>();

/**
 * Decides whether column `c` holds identifiers: every value different, or nearly every one. A big
 * table is judged by its first rows (`firstSample`), as the column's menu judges it: unique there
 * is probably unique.
 */
function identifiers(
	rows: Row[],
	c: string,
	title?: string,
	locale?: string
): boolean {
	let byColumn = distinct.get(rows);
	if (!byColumn) distinct.set(rows, (byColumn = new Map()));
	const sample = firstSample(rows);
	const by = keyedBy(c, title, locale);
	let n = byColumn.get(by);
	if (n === undefined) {
		n = new Set(sample.map((r) => valueKey(r.cells[c], title, locale))).size;
		byColumn.set(by, n);
	}
	return (
		(sample.length > 1 && n === sample.length)
		|| isMostlyUnique(n, sample.length)
	);
}

/** Finds the bin `n` falls in; the top edge belongs to the last bin, as in `histogram`. */
function binOf(edges: number[], n: number): number {
	let lo = 0;
	let hi = edges.length - 2;
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1;
		if (edges[mid] <= n) lo = mid;
		else hi = mid - 1;
	}
	return lo;
}
