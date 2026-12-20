// Turns a table's rows into a scatter's dots: what TableView hands ScatterChart.
import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';
import { amountIn } from '@arbitrary-ui/core/infer/values/money';
import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
import { quantileOf } from '@arbitrary-ui/core/infer/summary';

/** Counts the palette slots before they run out: past them, the rarer values share the neutral "Other". */
export const SCATTER_SERIES = MAX_SERIES - 1;

export interface ScatterPoint {
	x: number;
	y: number;
	/** Holds the color slot: an index into `series`; 0 without a color column. */
	series: number;
	/** Names what the row is, for the tooltip. */
	label: string;
}

/**
 * Makes one dot per row with a number in both columns. With `colorOf`, dots are colored by its text:
 * the commonest values get a slot each, the rest share the last one, named `other`.
 */
export function scatterPoints(
	rows: Row[],
	x: ColumnKey,
	y: ColumnKey,
	opts: {
		labelOf: (r: Row) => string;
		colorOf?: (r: Row) => string;
		other: string;
	}
): { points: ScatterPoint[]; series: string[] } {
	const { colorOf } = opts;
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
		const px = amountIn(r.cells[x]);
		const py = amountIn(r.cells[y]);
		if (px === undefined || py === undefined) return [];
		return [
			{
				x: px,
				y: py,
				series: colorOf ? (slot.get(colorOf(r)) ?? 0) : 0,
				label: opts.labelOf(r)
			}
		];
	});
	return { points, series: colorOf ? series : [] };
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
	return (v) => (v < low ? (low - v) / unit : v > high ? (v - high) / unit : 0);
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
