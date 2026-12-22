// Remembers the columns a table's header names, for rows read from a table's text (a CSV's, a
// markdown table's) where no row holds a value under one of them. Rows are objects of the values
// they have, so such a column would be in none of them and the table wouldn't show it, though the
// file has it: a column just added, or one an export leaves empty. Kept beside the rows, not in
// them: the data holds no value there.

const HEADERS = new WeakMap<object, readonly string[]>();

/** Tells whether the rows leave a column of the header out altogether; stops at the first row that holds them all, in most tables the first. */
function leavesColumnOut(
	names: readonly string[],
	rows: readonly Record<string, unknown>[]
): boolean {
	const missing = new Set(names);
	for (const row of rows) {
		for (const name of missing)
			if (Object.hasOwn(row, name)) missing.delete(name);
		if (!missing.size) return false;
	}
	return missing.size > 0;
}

/** Remembers `names` as the header of `rows`, where they leave one of its columns out; without rows, all of them. */
export function rememberHeader(
	rows: readonly Record<string, unknown>[],
	names: readonly string[]
): void {
	if (leavesColumnOut(names, rows)) HEADERS.set(rows, names);
}

/** Remembers the header of `rows` for the copy of them, `copy`, too. */
export function keepHeader(rows: object, copy: object): void {
	const names = HEADERS.get(rows);
	if (names) HEADERS.set(copy, names);
}

/** Gives the header's columns of rows that leave one of them out (rememberHeader); undefined for any other value. */
export const headerColumns = (rows: unknown): readonly string[] | undefined =>
	typeof rows === 'object' && rows !== null ? HEADERS.get(rows) : undefined;
