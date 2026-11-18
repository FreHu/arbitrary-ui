// Keeping a number in range: an index in a list, a share between 0 and 1, a step round the ends.

/** `i` held to an index of a list of `n`: 0 … n-1. */
export const clampIndex = (i: number, n: number) =>
	Math.max(0, Math.min(n - 1, i));

/** `v` held between 0 and 1. */
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** `i` as an index of a list of `n`, past either end round to the other. */
export const wrapIndex = (i: number, n: number) => ((i % n) + n) % n;
