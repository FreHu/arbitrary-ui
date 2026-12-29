// Reads a column's dates as its cells show them. Whatever takes a day, a month or an hour from a date
// (groups, filters, charts) reads it here, so it counts a cell on the day the cell shows.
import type { FieldOptions } from '../aui';
import { wordsOf } from '../keys';
import type { FormatOptions } from '../values';
import { dateReader } from './dates';
import { wallTime } from './wall-time';

/**
 * Reads a value as the time its cell shows, in ms on that clock read in UTC (see wallTime); undefined
 * for a value that is no date.
 */
export type TimeReader = (v: unknown) => number | undefined;

/**
 * Builds the reader of column `key`'s times. A time with no zone, a day alone and a month or week (its
 * first day) read as written; any other moment on the clock of the zone dates are shown in.
 */
export function shownTimes(
	key: string,
	format: Pick<FormatOptions, 'timeZone'>,
	fieldOptions?: FieldOptions
): TimeReader {
	const read = dateReader(wordsOf(key, fieldOptions), fieldOptions);
	const { timeZone } = format;
	return (v) => {
		const date = read(v);
		return date && (date.zoned ? wallTime(date.ms, timeZone) : date.ms);
	};
}

/**
 * Tells whether any of a column's `values` shows on the clock of the reader's time zone, so its day, month and hour
 * differ from one zone to the next.
 */
export function showsInZone(
	key: string,
	values: Iterable<unknown>,
	fieldOptions?: FieldOptions
): boolean {
	const read = dateReader(wordsOf(key, fieldOptions), fieldOptions);
	for (const v of values) if (read(v)?.zoned) return true;
	return false;
}
