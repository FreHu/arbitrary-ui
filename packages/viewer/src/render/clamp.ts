// Keeps a number in range: an index in a list, a share between 0 and 1, a step round the ends.

/** Holds `i` to an index of a list of `n`: 0 … n-1. */
export const clampIndex = (i: number, n: number) =>
	Math.max(0, Math.min(n - 1, i));

/** Holds `v` between 0 and 1. */
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Turns `i` into an index of a list of `n`, past either end round to the other. */
export const wrapIndex = (i: number, n: number) => ((i % n) + n) % n;

/** Finds the slot of `n` slots, each `size` wide, that `offset` pixels from the first one's edge falls in; past either end gives the nearest slot. */
export const slotAt = (offset: number, size: number, n: number) =>
	clampIndex(Math.floor(offset / size), n);

/** Finds the nearest of `n` points spread evenly from one end of `width` pixels to the other, for a position `offset` pixels along. */
export const nearestAt = (offset: number, width: number, n: number) =>
	clampIndex(Math.round((offset / width) * (n - 1)), n);
