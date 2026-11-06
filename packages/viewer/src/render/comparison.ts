// What a table marks when it compares: a pivot's cells that disagree or are missing, and how a
// value moved between two versions of the rows.
import type { ColumnKey, Row, RowKey } from '@arbitrary-ui/core/infer/shape';
import { differingCells } from '@arbitrary-ui/core/infer/table';
import type { Delta } from './table-view';

/**
 * Per row, the cells worth a look. A `differs` pivot flags values that disagree with the
 * majority; a `missing` pivot (translations) flags the columns lacking the key.
 */
export function pivotDiffs(
	rows: Row[],
	valueColumns: ColumnKey[],
	kind: 'differs' | 'missing'
): Map<RowKey, Set<string>> {
	return new Map(
		rows.map((r) => [
			r.key,
			kind === 'missing'
				? new Set(valueColumns.filter((c) => !(c in r.cells)))
				: differingCells(r, valueColumns)
		])
	);
}

/** Rows with at least one flagged cell. */
export const flaggedCount = (diffs: Map<RowKey, Set<string>>) =>
	[...diffs.values()].filter((d) => d.size).length;

/** How much a number moved, signed, its size as `format` writes it; none when it didn't. */
export function signedChange(
	old: unknown,
	now: unknown,
	format: (size: number) => string
): Delta | undefined {
	if (typeof old !== 'number' || typeof now !== 'number') return undefined;
	const d = now - old;
	if (!d) return undefined;
	return { text: `${d > 0 ? '+' : '−'}${format(Math.abs(d))}`, up: d > 0 };
}
