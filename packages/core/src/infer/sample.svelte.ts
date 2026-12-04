/** Sets how many items a guess reads until the reader picks otherwise (display settings). */
export const DEFAULT_SAMPLE_SIZE = 5000;

let size = $state(DEFAULT_SAMPLE_SIZE);

/**
 * Says how many rows (or a list's items) a guess about the data reads: whether a column's values
 * are unique, which columns start hidden, what the structure says about each field. Past it, the
 * rest is counted but not looked at, so a file of a million rows costs what one of 5,000 does. A
 * guess read from part of the data says so where it shows. A table with more rows than this
 * shows no value distribution under its headings, which count every row. Reactive: a view that reads it
 * follows the reader's setting.
 */
export const sampleSize = () => size;

/** Sets how many items a guess reads: the reader's display setting, kept by the host. */
export function setSampleSize(n: number) {
	size = n;
}

/** Returns the first sampleSize() of `items`: all of them when there are no more. */
export function firstSample<T>(items: T[]): T[] {
	const n = size;
	return items.length > n ? items.slice(0, n) : items;
}
