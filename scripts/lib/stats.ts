/** Finds the value `p` (0 to 1) of the way through `xs` once sorted; the median at 0.5, the upper of two middles when there are evenly many. */
export const percentile = (xs: number[], p: number) =>
	[...xs].sort((a, b) => a - b)[Math.floor(xs.length * p)];

/** Finds the middle of `xs` once sorted; the upper of the two middles when there are evenly many. */
export const median = (xs: number[]) => percentile(xs, 0.5);

/** Formats `xs` as `median unit (min–max)`, as a report line shows a set of runs. */
export const summary = (xs: number[], unit = '') =>
	`${median(xs)}${unit} (${Math.min(...xs)}–${Math.max(...xs)})`;
