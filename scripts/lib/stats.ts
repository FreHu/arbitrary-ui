/** Finds the middle of `xs` once sorted; the upper of the two middles when there are evenly many. */
export const median = (xs: number[]) =>
	[...xs].sort((a, b) => a - b)[xs.length >> 1];
