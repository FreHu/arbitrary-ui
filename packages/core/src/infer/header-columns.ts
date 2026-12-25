// Remembers the columns a table's header names, for rows read from a table's text (a CSV's, a
// markdown table's) that don't tell them by themselves. Rows are objects of the values they have. A column
// with no value in any row would be in none of them, though the file has it: a column just added, or
// one an export leaves empty. One empty in the first rows would come after the others, and move as its cell is
// filled. Kept beside the rows, not in them: the data holds no value there.

const HEADERS = new WeakMap<object, readonly string[]>();

/**
 * Tells whether the rows show the header's columns by themselves, all of them and in its order, as they come up row
 * by row; stops at the row that holds the last of them, in most tables the first.
 */
function tellHeader(
	names: readonly string[],
	rows: readonly Record<string, unknown>[]
): boolean {
	// An object lists fields named by a number (`2024`) before its others, whatever order they were written in.
	if (names.some((n) => /^\d+$/.test(n))) return false;
	const missing = new Set(names);
	let next = 0;
	for (const row of rows) {
		for (const name of missing)
			if (Object.hasOwn(row, name)) {
				if (names[next++] !== name) return false;
				missing.delete(name);
			}
		if (!missing.size) return true;
	}
	return !missing.size;
}

/** Remembers `names` as the header of `rows`, where they don't tell its columns by themselves; without rows, all of them. */
export function rememberHeader(
	rows: readonly Record<string, unknown>[],
	names: readonly string[]
): void {
	if (!tellHeader(names, rows)) HEADERS.set(rows, names);
}

/** Remembers the header of `rows` for the copy of them, `copy`, too. */
export function keepHeader(rows: object, copy: object): void {
	const names = HEADERS.get(rows);
	if (names) HEADERS.set(copy, names);
}

/** Gives the header's columns of rows that don't tell them by themselves (rememberHeader); undefined for any other value. */
export const headerColumns = (rows: unknown): readonly string[] | undefined =>
	typeof rows === 'object' && rows !== null ? HEADERS.get(rows) : undefined;
