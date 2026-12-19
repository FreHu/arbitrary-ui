// Says where a CSV's tables are in what it reads as, for the page to show them as tables.
import type { Path } from './aui';

/**
 * Holds one table a CSV reads into: where its record is, where its rows and the file's own totals
 * are, and how big it is. A table whose rows are the record itself has `rows` equal to `at`.
 */
export interface TablePart {
	/** Says where the table is: the record that holds its rows, or the rows themselves. */
	at: Path;
	/** Says where its rows are; unset for a part of names and values (IBKR's `Statement`). */
	rows?: Path;
	/** Says where the file's totals rows are, written after the rows; unset where it writes none. */
	totals?: Path;
	/** Counts its rows, or its fields when it has no rows: the tabs show it, and open the biggest. */
	size: number;
}

/** Moves parts read from a table's own text under `prefix`, where its value sits in the file's. */
export const rebasedParts = (
	parts: readonly TablePart[] | undefined,
	prefix: Path
): TablePart[] =>
	(parts ?? []).map((p) => ({
		...p,
		at: [...prefix, ...p.at],
		...(p.rows && { rows: [...prefix, ...p.rows] }),
		...(p.totals && { totals: [...prefix, ...p.totals] })
	}));
