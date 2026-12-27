// Turns a table's rows into a scatter's dots: what TableView hands ScatterChart.
import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';
import { amountIn } from '@arbitrary-ui/core/infer/values/money';
import { holdsValue } from '@arbitrary-ui/core/infer/table';
import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { shownTimes } from '@arbitrary-ui/core/infer/values/shown-time';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { quantileOf } from '@arbitrary-ui/core/infer/summary';

/** Counts the palette slots before they run out: past them, the rarer values share the neutral "Other". */
export const SCATTER_SERIES = MAX_SERIES - 1;

/** Gives what reads a column's amounts: asked once a column, not once a cell. */
export type AmountsOf = (c: ColumnKey) => (v: unknown) => number | undefined;
const cellAmounts: AmountsOf = () => amountIn;

export interface ScatterPoint {
	x: number;
	y: number;
	/** Holds the color slot: an index into `series`; 0 without a color column. */
	series: number;
	/** Names what the row is, for the tooltip. */
	label: string;
	/** Holds the date across as its cell is written; unset where numbers go across. */
	date?: string | number;
}

/**
 * Makes one dot per row with a number in both columns, or with `timeOf` a date across (timesIn). With `colorOf`, dots are colored by its text:
 * the commonest values get a slot each, the rest share the last one, named `other`.
 */
export function scatterPoints(
	rows: Row[],
	x: ColumnKey,
	y: ColumnKey,
	opts: {
		labelOf: (r: Row) => string;
		colorOf?: (r: Row) => string;
		timeOf?: (r: Row) => number | undefined;
		/** Reads a column's amounts, where its cells state them as text. */
		amountsOf?: AmountsOf;
		other: string;
	}
): { points: ScatterPoint[]; series: string[] } {
	const { colorOf, timeOf, amountsOf = cellAmounts } = opts;
	const [xOf, yOf] = [amountsOf(x), amountsOf(y)];
	const counts = new Map<string, number>();
	if (colorOf)
		for (const r of rows) {
			const k = colorOf(r);
			counts.set(k, (counts.get(k) ?? 0) + 1);
		}
	const ranked = [...counts].sort((a, b) => b[1] - a[1]).map(([k]) => k);
	const series =
		ranked.length > SCATTER_SERIES
			? [...ranked.slice(0, SCATTER_SERIES - 1), opts.other]
			: ranked;
	const slot = new Map(
		ranked.map((k, i) => [k, Math.min(i, series.length - 1)])
	);
	const points = rows.flatMap((r) => {
		const px = timeOf ? timeOf(r) : xOf(r.cells[x]);
		const py = yOf(r.cells[y]);
		if (px === undefined || py === undefined) return [];
		return [
			{
				x: px,
				y: py,
				series: colorOf ? (slot.get(colorOf(r)) ?? 0) : 0,
				label: opts.labelOf(r),
				...(timeOf && { date: r.cells[x] as string | number })
			}
		];
	});
	return { points, series: colorOf ? series : [] };
}

/** Builds what reads column `c`'s cells as the times they show, for `timeOf`. */
export function timesIn(
	c: ColumnKey,
	format: FormatOptions,
	options: FieldOptions | undefined
): (r: Row) => number | undefined {
	const timeOf = shownTimes(c, format, options);
	return (r) => timeOf(r.cells[c]);
}

/**
 * Says why a scatter of `rows` has no dot: a column the table lacks, one `across` with no number or
 * date (`timeOf` reads dates), one up with no number, or no item with both.
 */
export type NoDots =
	| { why: 'missing' | 'across' | 'up'; column: ColumnKey }
	| { why: 'pairs' };

/**
 * Finds why no item makes a dot, from every row of the table, `rows`, whatever a filter leaves. Call it
 * where there is none.
 */
export function whyNoDots(
	rows: Row[],
	x: ColumnKey,
	y: ColumnKey,
	has: (c: ColumnKey) => boolean,
	timeOf?: (r: Row) => number | undefined,
	amountsOf: AmountsOf = cellAmounts
): NoDots {
	const missing = [x, y].find((c) => !has(c));
	if (missing !== undefined) return { why: 'missing', column: missing };
	const lacks = (c: ColumnKey, read: (r: Row) => number | undefined) =>
		rows.some((r) => holdsValue(r.cells[c]))
		&& !rows.some((r) => read(r) !== undefined);
	const amountOf = (c: ColumnKey) => {
		const read = amountsOf(c);
		return (r: Row) => read(r.cells[c]);
	};
	if (lacks(x, timeOf ?? amountOf(x))) return { why: 'across', column: x };
	if (lacks(y, amountOf(y))) return { why: 'up', column: y };
	return { why: 'pairs' };
}

/**
 * Tells how far past the fences a value lies, in spreads of its middle half (Tukey's 1.5 × IQR);
 * 0 inside them.
 */
function outlyingness(values: number[]): (v: number) => number {
	const sorted = values.toSorted((a, b) => a - b);
	const q1 = quantileOf(sorted, 0.25);
	const q3 = quantileOf(sorted, 0.75);
	const iqr = q3 - q1;
	// Most values alike leave no spread: anything else is past the fence by its own distance.
	const unit = iqr || 1;
	const low = q1 - 1.5 * iqr;
	const high = q3 + 1.5 * iqr;
	return (v) => Math.max(low - v, v - high, 0) / unit;
}

/**
 * Picks at most `limit` of `points`, in their order: the lowest and highest on each axis, then the
 * outliers furthest out (up to a quarter of `limit`), then an even spread of the rest. A sample by
 * stride alone would drop the few dots a reader looks for first.
 */
export function samplePoints<P extends { x: number; y: number }>(
	points: P[],
	limit: number
): P[] {
	if (points.length <= limit) return points;
	const kept = new Set<number>();
	const ends = (axis: 'x' | 'y') => {
		let lo = 0;
		let hi = 0;
		points.forEach((p, i) => {
			if (p[axis] < points[lo][axis]) lo = i;
			if (p[axis] > points[hi][axis]) hi = i;
		});
		kept.add(lo).add(hi);
	};
	ends('x');
	ends('y');
	const outX = outlyingness(points.map((p) => p.x));
	const outY = outlyingness(points.map((p) => p.y));
	const outliers = points
		.map((p, i) => ({ i, far: Math.max(outX(p.x), outY(p.y)) }))
		.filter((o) => o.far > 0)
		.sort((a, b) => b.far - a.far)
		.slice(0, Math.floor(limit / 4));
	for (const o of outliers) kept.add(o.i);
	const room = limit - kept.size;
	const rest = points.length - kept.size;
	const step = rest / room;
	let next = 0;
	let seen = 0;
	return points.filter((_, i) => {
		if (kept.has(i)) return true;
		const take = seen++ >= next && room > 0;
		if (take) next += step;
		return take;
	});
}
