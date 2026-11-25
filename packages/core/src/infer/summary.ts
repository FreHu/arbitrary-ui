// The figures a column of numbers is summed up by: the footer's totals, the strip's hover, a summary
// of every column and `arbitrary-ui report` all read them from here, so they agree.
import { deviation, fsum, quantileSorted } from 'd3-array';
import { amountOf, isEmpty } from './guards';

/** Lists the percentiles a summary gives beside the quartiles. */
export const PERCENTILES = [90, 95, 99] as const;
export type Percentile = (typeof PERCENTILES)[number];

/** Holds what a column of numbers sums up to. */
export interface Summary {
	/** Counts the cells read as numbers: every figure stands on these. */
	count: number;
	/** Counts the empty cells: no such field, `null` or `""`. */
	empty: number;
	/** Counts the cells that hold something other than a number. */
	other: number;
	sum: number;
	mean: number;
	/** Holds the sample standard deviation (n − 1), as Excel's `STDEV.S` and pandas; none below two values. */
	stdev: number | undefined;
	min: number;
	q1: number;
	median: number;
	q3: number;
	max: number;
	/** Holds each percentile there are enough values for (`valuesFor`), and no other. */
	percentiles: Partial<Record<Percentile, number>>;
	/** Sets how many decimals the figures show: one more than the most any value is written with. */
	decimals: number;
}

/** Caps the decimals a figure shows, so a value like 0.30000000000000004 doesn't spell out its error. */
const MAX_DECIMALS = 10;

/**
 * Returns how many values percentile `p` needs to mean more than the extreme value: 10 for p90,
 * 20 for p95, 100 for p99.
 */
export function valuesFor(p: number): number {
	return Math.ceil(100 / (100 - p));
}

/**
 * Computes a quantile, 0 to 1, of values sorted ascending, by linear interpolation between the
 * closest ranks: Excel's `PERCENTILE.INC`, NumPy's and pandas' default, R's type 7.
 */
export function quantileOf(sorted: number[], q: number): number {
	return quantileSorted(sorted, q)!;
}

/** Counts the decimals a number is written with, `1.25e-7` as 9. */
function decimalsOf(n: number): number {
	const [mantissa, exponent] = String(Math.abs(n)).split('e');
	const decimals = mantissa.split('.')[1]?.length ?? 0;
	return Math.max(0, decimals - Number(exponent ?? 0));
}

/**
 * Sums up a column's cells. `read` turns a cell into its number, or undefined for one that holds
 * something else: amounts by default (numbers, and digits in a string), a date's time for dates.
 * Returns undefined when no cell is a number.
 */
export function summarize(
	cells: readonly unknown[],
	read: (v: unknown) => number | undefined = amountOf
): Summary | undefined {
	const values: number[] = [];
	let empty = 0;
	for (const v of cells) {
		if (isEmpty(v)) {
			empty++;
			continue;
		}
		const n = read(v);
		if (n !== undefined && Number.isFinite(n)) values.push(n);
	}
	if (!values.length) return undefined;
	const sorted = values.sort((a, b) => a - b);
	const count = sorted.length;
	const sum = fsum(sorted);
	const percentiles: Summary['percentiles'] = {};
	for (const p of PERCENTILES)
		if (count >= valuesFor(p)) percentiles[p] = quantileOf(sorted, p / 100);
	let decimals = 0;
	for (const n of sorted) decimals = Math.max(decimals, decimalsOf(n));
	return {
		count,
		empty,
		other: cells.length - empty - count,
		sum,
		mean: sum / count,
		stdev: deviation(sorted),
		min: sorted[0],
		q1: quantileOf(sorted, 0.25),
		median: quantileOf(sorted, 0.5),
		q3: quantileOf(sorted, 0.75),
		max: sorted[count - 1],
		percentiles,
		decimals: Math.min(decimals + 1, MAX_DECIMALS)
	};
}
