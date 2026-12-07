// Counts what a column holds for the value distribution under its heading: shares of its values, or how its
// numbers or dates spread. The same rows as the column's filter menu (every other filter applied),
// so the two give the same numbers; what the column's own filter drops is counted apart.
import { MAX_SERIES } from './shapes/bars';
import { dayNumber } from './shapes/buckets';
import { toDate } from './values/dates';
import { DAY_MS } from './values/time-units';
import {
	isMostlyUnique,
	valueCounts,
	valueKey,
	type ValueCount
} from './filters';
import { amountIn } from './values/money';
import { summarize, type Summary } from './summary';
import { firstSample } from './sample.svelte';
import type { Row } from './shape';
import { histogram, itemCount, type ColumnKind, type ValueText } from './table';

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
			 * a day's midnight in UTC standing for that day in the reader's time zone: read it back in UTC.
			 */
			edges: number[];
			counts: number[];
			kept: number[];
			/** Marks edges that are times in ms, not amounts. */
			dates: boolean;
			/** Marks whole numbers in whole-number bins: bin `i` holds `edges[i]` to `edges[i + 1] - 1`. */
			discrete: boolean;
			/**
			 * Sums up the same rows the bars count: what hovering the value distribution says (median, spread), and
			 * where its ticks mark the quartiles. Dates as times in ms.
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
 * a big table), whatever the filters leave. Dates are counted by their day in `timeZone`, so a bar
 * holds whole days and a span of bars is a span of days.
 */
export function valueDistribution(
	pool: Row[],
	c: string,
	kind: ColumnKind,
	o: {
		keeps?: (r: Row) => boolean;
		locale?: string;
		timeZone?: string;
		all?: Row[];
	} = {}
): ValueDistribution | undefined {
	if (!pool.length) return undefined;
	const { keeps, locale, timeZone, all = pool } = o;
	const kept = keeps ?? (() => true);
	if (kind === 'measure' || kind === 'date') {
		const dates = kind === 'date';
		const points = pool.flatMap((r) => {
			const v = r.cells[c];
			const n = dates ? dayOf(v, timeZone) : amountIn(v);
			return n === undefined || !Number.isFinite(n)
				? []
				: [{ n, kept: kept(r) }];
		});
		const h = histogram(
			points.map((p) => p.n),
			MAX_BINS
		);
		const summary = summarize(
			pool.map((r) => r.cells[c]),
			dates ? (v) => toDate(v)?.getTime() : amountIn
		);
		if (!h || !summary) return undefined;
		const keptCounts = new Array<number>(h.counts.length).fill(0);
		for (const p of points) if (p.kept) keptCounts[binOf(h.edges, p.n)]++;
		return {
			kind: 'bins',
			edges: dates ? h.edges.map((d) => d * DAY_MS) : h.edges,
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
	if (identifiers(all, c)) return undefined;
	// Lists of objects read "3 items": shares of those texts say only which sizes repeat.
	if (pool.some((r) => itemCount(r.cells[c]) !== undefined)) return undefined;
	const counts = valueCounts(pool, c, locale);
	// The rows left, each its own value: a value distribution of equal parts says no more than the rows.
	if (pool.length > 1 && counts.length === pool.length) return undefined;
	const keptOf = new Map<ValueText, number>();
	if (keeps)
		for (const r of pool) {
			if (!keeps(r)) continue;
			const k = valueKey(r.cells[c]);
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
 * Counts the days from 1970-01-01 to the day `v` falls on in `timeZone`: whole numbers, so the
 * histogram's bars hold whole days.
 */
function dayOf(v: unknown, timeZone?: string): number | undefined {
	const d = toDate(v);
	return d && dayNumber(d, timeZone);
}

/** Remembers each table's distinct values per column: counted once, not on every filter change. */
const distinct = new WeakMap<Row[], Map<string, number>>();

/**
 * Decides whether column `c` holds identifiers: every value different, or nearly every one. A big
 * table is judged by its first rows (`firstSample`), as the column's menu judges it: unique there
 * is probably unique.
 */
function identifiers(rows: Row[], c: string): boolean {
	let byColumn = distinct.get(rows);
	if (!byColumn) distinct.set(rows, (byColumn = new Map()));
	const sample = firstSample(rows);
	let n = byColumn.get(c);
	if (n === undefined) {
		n = new Set(sample.map((r) => valueKey(r.cells[c]))).size;
		byColumn.set(c, n);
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
