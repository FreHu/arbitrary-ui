/** Describes how a group's values spread: the middle half in a box, whiskers to the rest, outliers apart. */
export interface Spread {
	count: number;
	min: number;
	q1: number;
	median: number;
	q3: number;
	max: number;
	/** Holds the furthest values within 1.5 box-lengths of the box (Tukey's fences). */
	low: number;
	high: number;
	/** Holds values beyond the fences. */
	outliers: number[];
}

/** Computes a quantile by linear interpolation between the closest ranks, of values sorted ascending. */
function quantile(sorted: number[], q: number): number {
	const at = (sorted.length - 1) * q;
	const i = Math.floor(at);
	return (
		sorted[i]
		+ (sorted[Math.min(i + 1, sorted.length - 1)] - sorted[i]) * (at - i)
	);
}

/** Returns undefined without a finite value. */
export function spread(values: number[]): Spread | undefined {
	const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
	if (!sorted.length) return undefined;
	const q1 = quantile(sorted, 0.25);
	const q3 = quantile(sorted, 0.75);
	const reach = (q3 - q1) * 1.5;
	const inside = sorted.filter((v) => v >= q1 - reach && v <= q3 + reach);
	return {
		count: sorted.length,
		min: sorted[0],
		q1,
		median: quantile(sorted, 0.5),
		q3,
		max: sorted.at(-1)!,
		low: inside[0] ?? q1,
		high: inside.at(-1) ?? q3,
		outliers: sorted.filter((v) => v < q1 - reach || v > q3 + reach)
	};
}
