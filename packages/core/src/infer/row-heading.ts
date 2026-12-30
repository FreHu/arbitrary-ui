// Picks the column whose cells head their rows. A screen reader says a row's heading with each value of it, so a
// wrong one is worse than none: without one it says the row's number.
import { isPrimitive, type ColumnKey } from './shape';
import { titleRank } from './title-rank';

/** Counts the rows asked whether a column tells them apart: the first ones, as every row of a large table takes long. */
const SAMPLE = 1000;
/** Limits how long a heading is: it is said again on every row. */
const MAX_LENGTH = 80;
/** Rates a name (titleRank): two people of one name are still better told by it than by a number. */
const NAME = 5;
/** Rates the least a field may (titleRank): an ID. A category names no item. */
const ID = 2;
/** Says how many of the names have to differ: a product's name in a list of orders is the same in many. */
const MOSTLY = 0.9;

/**
 * Finds the column that names the rows: the `title` option's, else a name, a handle, a code or an ID, in this order,
 * whose values tell the rows apart. None where no column does.
 */
export function rowHeadingOf(
	rows: readonly Record<string, unknown>[],
	columns: readonly ColumnKey[],
	title?: string
): ColumnKey | undefined {
	const stated = columns.find((c) => c === title);
	if (stated !== undefined) return stated;
	const sample = rows.slice(0, SAMPLE);
	return columns
		.map((c) => ({ c, rank: titleRank(c) }))
		.filter(({ rank }) => rank >= ID)
		.sort((a, b) => b.rank - a.rank)
		.find(({ c, rank }) =>
			tellsApart(
				sample.map((r) => r[c]),
				rank === NAME ? MOSTLY : 1
			)
		)?.c;
}

/** Tells whether the values are all short and filled in, and at least `share` of them different. */
function tellsApart(values: readonly unknown[], share: number): boolean {
	const seen = new Set<string>();
	for (const v of values) {
		if (!isPrimitive(v) || v === null || v === undefined) return false;
		const text = String(v).trim();
		if (!text || text.length > MAX_LENGTH) return false;
		seen.add(text);
	}
	return values.length > 0 && seen.size >= values.length * share;
}
