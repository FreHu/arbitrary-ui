import { niceStep } from './table';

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
