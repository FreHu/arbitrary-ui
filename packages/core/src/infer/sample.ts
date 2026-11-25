/**
 * Limits how many rows (or a list's items) a guess about the data reads: whether a column's values
 * are unique, which columns start hidden, what the structure says about each field. Past it, the
 * rest is counted but not looked at, so a file of a million rows costs what one of 5,000 does. A
 * guess read from part of the data says so where it shows.
 */
export const SAMPLE_SIZE = 5000;

/** Returns the first SAMPLE_SIZE of `items`: all of them when there are no more. */
export function firstSample<T>(items: T[]): T[] {
	return items.length > SAMPLE_SIZE ? items.slice(0, SAMPLE_SIZE) : items;
}
