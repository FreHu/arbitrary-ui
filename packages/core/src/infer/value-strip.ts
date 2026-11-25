// Counts what a column holds for the strip under its heading: shares of its values, or how its
// numbers or dates spread. The same rows as the column's filter menu (every other filter applied),
// so the two give the same numbers; what the column's own filter drops is counted apart.
import { MAX_SERIES } from './bars';
import { toDate } from './dates';
import {
	isMostlyUnique,
	valueCounts,
	valueKey,
	type ValueCount
} from './filters';
import { amountOf } from './guards';
import { firstSample } from './sample';
import type { Row } from './shape';
import { histogram, type ColumnKind, type RawText } from './table';

/** Holds one value's share: how many rows hold it, and how many of them the column's filter keeps. */
export interface StripShare extends ValueCount {
	kept: number;
}

export type ValueStrip =
	| {
			kind: 'shares';
			/** Lists the values with a colour of their own, most common first. */
			shares: StripShare[];
			/** Holds the values folded into one neutral segment: how many, and their rows. */
			rest?: { values: number; count: number; kept: number };
			total: number;
	  }
	| {
			kind: 'bins';
			/** Holds the bins' edges: bin `i` runs from `edges[i]` to `edges[i + 1]`. */
			edges: number[];
			counts: number[];
			kept: number[];
			/** Marks edges that are times in ms, not amounts. */
			dates: boolean;
			/** Marks whole numbers in whole-number bins: bin `i` holds `edges[i]` to `edges[i + 1] - 1`. */
			discrete: boolean;
	  };

/** Sets how many bars a column of numbers or dates gets at most: the strip is a column wide. */
const MAX_BINS = 24;

/**
 * Counts column `c` over `pool`, the rows every other filter leaves. `keeps` tells whether the
 * column's own filter keeps a row; without one, every row is kept. Returns undefined where a strip
 * would say nothing: no rows, a column of identifiers, or rows left that each hold their own value.
 * `all` holds every row of the table: a column is judged an identifier by them (its first rows, in
 * a big table), whatever the filters leave.
 */
export function valueStrip(
	pool: Row[],
	c: string,
	kind: ColumnKind,
	keeps: ((r: Row) => boolean) | undefined,
	locale?: string,
	all: Row[] = pool
): ValueStrip | undefined {
	if (!pool.length) return undefined;
	const kept = keeps ?? (() => true);
	if (kind === 'measure' || kind === 'date') {
		const dates = kind === 'date';
		const points = pool.flatMap((r) => {
			const v = r.cells[c];
			const n = dates ? toDate(v)?.getTime() : amountOf(v);
			return n === undefined || !Number.isFinite(n)
				? []
				: [{ n, kept: kept(r) }];
		});
		const h = histogram(
			points.map((p) => p.n),
			MAX_BINS
		);
		if (!h) return undefined;
		const keptCounts = new Array<number>(h.counts.length).fill(0);
		for (const p of points) if (p.kept) keptCounts[binOf(h.edges, p.n)]++;
		return {
			kind: 'bins',
			edges: h.edges,
			counts: h.counts,
			kept: keptCounts,
			dates,
			discrete:
				h.edges.every(Number.isInteger)
				&& points.every((p) => Number.isInteger(p.n))
		};
	}
	if (identifiers(all, c)) return undefined;
	const counts = valueCounts(pool, c, locale);
	// The rows left, each its own value: a strip of equal parts says no more than the rows.
	if (pool.length > 1 && counts.length === pool.length) return undefined;
	const keptOf = new Map<RawText, number>();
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
					values: folded.length,
					count: folded.reduce((n, s) => n + s.count, 0),
					kept: folded.reduce((n, s) => n + s.kept, 0)
				}
			: undefined,
		total: pool.length
	};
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
