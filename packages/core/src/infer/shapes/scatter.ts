import { niceStep } from '../table';

/**
 * Computes Pearson's correlation of paired values: 1 when they rise together in a straight line, -1 when
 * one falls as the other rises, near 0 when they don't move together. Undefined with fewer than
 * three pairs or when either side doesn't vary.
 */
export function correlation(xs: number[], ys: number[]): number | undefined {
	const n = Math.min(xs.length, ys.length);
	if (n < 3) return undefined;
	let mx = 0;
	let my = 0;
	for (let i = 0; i < n; i++) {
		mx += xs[i];
		my += ys[i];
	}
	mx /= n;
	my /= n;
	let sxy = 0;
	let sxx = 0;
	let syy = 0;
	for (let i = 0; i < n; i++) {
		const dx = xs[i] - mx;
		const dy = ys[i] - my;
		sxy += dx * dy;
		sxx += dx * dx;
		syy += dy * dy;
	}
	return sxx && syy ? sxy / Math.sqrt(sxx * syy) : undefined;
}

/**
 * Builds an axis over the values: round ends just outside them and at most `count` round steps between,
 * and the decimals a tick needs to show its step.
 */
/** Lists the scales ratings and scores are given on, smallest first: a quadrant chart splits at their middle. */
const RATING_SCALES: [number, number][] = [
	[0, 1],
	[1, 5],
	[0, 5],
	[1, 10],
	[0, 10],
	[0, 100]
];

/**
 * Finds the scale values are given on, for a quadrant chart's axis, split at its middle: the smallest
 * rating scale holding them all (0–1, 1–5, 0–10, 0–100…), else the axis over them. The middle of
 * the scale, not of the data: when most features are useful, most sit on the useful side.
 */
export function quadrantScale(values: number[]): {
	min: number;
	max: number;
	ticks: number[];
	digits: number;
	middle: number;
} {
	let lo = Infinity;
	let hi = -Infinity;
	for (const v of values) {
		if (v < lo) lo = v;
		if (v > hi) hi = v;
	}
	if (!values.length) [lo, hi] = [0, 1];
	const scale = RATING_SCALES.find(([a, b]) => lo >= a && hi <= b);
	const a = scale ? axis(scale[0], scale[1]) : axis(lo, hi);
	const [min, max] = scale ?? [a.min, a.max];
	return {
		...a,
		min,
		max,
		ticks: a.ticks.filter((t) => t >= min && t <= max),
		middle: (min + max) / 2
	};
}

export function axis(
	lo: number,
	hi: number,
	count = 5
): { min: number; max: number; ticks: number[]; digits: number } {
	if (lo === hi) {
		const pad = Math.abs(lo) / 10 || 1;
		[lo, hi] = [lo - pad, hi + pad];
	}
	const step = niceStep((hi - lo) / count);
	const min = Math.floor(lo / step) * step;
	const max = Math.ceil(hi / step) * step;
	const ticks: number[] = [];
	// Rounded, so 0.1 + 0.2 lands on 0.3 and not on 0.30000000000000004.
	const digits = Math.max(0, -Math.floor(Math.log10(step)));
	for (let v = min; v <= max + step / 2; v += step)
		ticks.push(Number(v.toFixed(digits)));
	return {
		min,
		max,
		ticks,
		digits
	};
}
