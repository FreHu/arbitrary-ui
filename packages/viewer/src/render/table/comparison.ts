// Finds what a table marks when it compares: a pivot's cells that disagree or are missing, and how a
// value moved between two versions of the rows.
import type { ColumnKey, Row, RowKey } from '@arbitrary-ui/core/infer/shape';
import { differingCells } from '@arbitrary-ui/core/infer/table';
import { sameUnder, type CompareRules } from '@arbitrary-ui/core/infer/compare';
import {
	alwaysDiffering,
	type ComparedPlace
} from '@arbitrary-ui/core/infer/compare-suggest';
import type { Delta } from './table-view';

/** Finds where a line sits in each side of the comparison: its `segments` entry, else its key alone. */
export const segmentsOf = (
	segments: Map<string, string[]> | undefined,
	key: RowKey
): string[] => segments?.get(String(key)) ?? [String(key)];

/**
 * Finds, per row, the cells worth a look. A `differs` pivot flags values that disagree with the
 * majority, under the comparison's `rules` (a row's place in each side from `segments`); a
 * `missing` pivot (translations) flags the columns lacking the key.
 */
export function pivotDiffs(
	rows: Row[],
	valueColumns: ColumnKey[],
	kind: 'differs' | 'missing',
	rules?: CompareRules,
	segments?: Map<string, string[]>
): Map<RowKey, Set<string>> {
	const none = new Set<string>();
	return new Map(
		rows.map((r) => {
			if (kind === 'missing')
				return [r.key, new Set(valueColumns.filter((c) => !(c in r.cells)))];
			if (!rules) return [r.key, differingCells(r, valueColumns)];
			const at = segmentsOf(segments, r.key);
			if (!rules(at).compared) return [r.key, none];
			return [
				r.key,
				differingCells(r, valueColumns, (a, b) =>
					sameUnder(a, b, rules, at, true)
				)
			];
		})
	);
}

/** Tells whether a pivot row is one the comparison's rules leave out: shown, never a difference. */
export const notCompared = (
	row: Row,
	rules: CompareRules | undefined,
	segments: Map<string, string[]> | undefined
) => !!rules && !rules(segmentsOf(segments, row.key)).compared;

/**
 * Lists the fields that differ wherever they are compared and look like what changes by itself,
 * leaving out those `rules` already has a rule for.
 */
export const fieldsAlwaysDiffering = (
	places: readonly ComparedPlace[],
	rules: { fieldRule(name: string): unknown }
) =>
	alwaysDiffering(places).filter((f) => rules.fieldRule(f.field) === undefined);

/** Counts the rows with at least one flagged cell. */
export const flaggedCount = (diffs: Map<RowKey, Set<string>>) =>
	[...diffs.values()].filter((d) => d.size).length;

/** Formats how much a number moved, signed, its size as `format` writes it; none when it didn't. */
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
