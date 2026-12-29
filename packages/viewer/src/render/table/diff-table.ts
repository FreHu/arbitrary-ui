// Gives how a comparison of two lists shows as a table of items: the column that says what became of each,
// the headings of columns one side lacks, the options. DiffView draws it, export/plain-comparison.ts writes it.
import type {
	AuiOptions,
	FieldOptions,
	Path
} from '@arbitrary-ui/core/infer/aui';
import {
	comparedColumns,
	type rowLists,
	type RowStatus,
	type TableDiff
} from '@arbitrary-ui/core/infer/diff';
import { namedLeftOut } from '@arbitrary-ui/core/infer/left-out';
import { rowsFound } from '@arbitrary-ui/core/infer/place-cell-looks';
import { internalKey } from '@arbitrary-ui/core/infer/guards';
import { keyLabel } from '@arbitrary-ui/core/infer/keys';
import {
	columnKey,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { keepWritten } from '@arbitrary-ui/core/infer/values/written-digits';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';

/** Holds two lists by name, before first. */
type Lists = NonNullable<ReturnType<typeof rowLists>>;

/**
 * Gives the two lists compared with each cell showing as in its sheet, where they are a workbook's: the table of
 * changes is of neither sheet, so none of their options reach it. `under` holds what the document states.
 */
export function listsAsShown(
	[a, before, b, after]: Lists,
	path: Path,
	under: AuiOptions | undefined
): Lists {
	const shown = (name: string, list: Lists[1]) =>
		(rowsFound(
			list,
			list.map((_, i) => [...path, name, i]),
			under
		)?.rows as Lists[1] | undefined) ?? list;
	return [a, shown(a, before), b, shown(b, after)];
}

/** Names the column that says what became of an item. */
export const STATUS = columnKey(internalKey('change'));

/** Lists what can have become of an item, in the order the counts say it. */
export const STATUSES: readonly RowStatus[] = [
	'added',
	'removed',
	'changed',
	'expected',
	'same'
];

/** Gives the options of the Change column. */
export const statusOptions = (): FieldOptions => ({
	format: 'chip',
	tones: {
		added: 'good',
		removed: 'bad',
		changed: 'warn',
		expected: 'good',
		same: 'neutral'
	},
	values: Object.fromEntries(
		STATUSES.map((st) => [st, t(`diff.${st}` as const)])
	)
});

/** Counts the items of each kind there are, a phrase each: "3 added". */
export const statusCounts = (
	diff: TableDiff,
	count: (n: number) => string
): [RowStatus, string][] =>
	STATUSES.filter((st) => st !== 'expected' || diff.counts.expected).map(
		(st) => [
			st,
			t(`diff.count.${st}` as const, {
				count: diff.counts[st],
				n: count(diff.counts[st])
			})
		]
	);

/** Says which compared columns only one side has, a phrase a side: "Column IBAN removed". No item counts as changed by them. */
export function columnChanges(
	diff: TableDiff,
	format: FormatOptions
): ['added' | 'removed', string][] {
	return (['added', 'removed'] as const).flatMap((side) => {
		const names = comparedColumns(diff)
			.filter((c) => c.side === side)
			.map((c) => keyLabel(c.name, format));
		if (!names.length) return [];
		const added = side === 'added';
		const text =
			names.length === 1
				? t(added ? 'patch.columnAdded' : 'patch.columnRemoved', {
						column: names[0]
					})
				: t(added ? 'diff.columnsAdded' : 'diff.columnsRemoved', {
						columns: namedLeftOut(names)
					});
		return [[side, text] as ['added' | 'removed', string]];
	});
}

/** Lists the table's columns: what became of the item, then its fields. */
export const diffColumns = (diff: TableDiff): ColumnKey[] => [
	STATUS,
	...diff.columns.map((c) => columnKey(c.name))
];

/** Gives the items as rows, those that stayed the same only when asked. */
export const diffTableRows = (diff: TableDiff, same: boolean): Row[] =>
	diff.rows
		.filter((r) => same || r.status !== 'same')
		.map((r) => {
			const item = r.after ?? r.before ?? {};
			const cells = { [STATUS]: r.status, ...item };
			keepWritten(item, cells);
			return { key: r.key, cells };
		});

/**
 * Gives the options of the table of items: the comparison's own, where the reader's choices on the table
 * (its sort, its cards) are kept too. A `columns` list names fields, so the Change column stays before them. A
 * `compute` is worked out on each file's items, then compared as the rest are (ColumnModel.computedBefore).
 */
export const diffOptions = (
	fieldOptions: FieldOptions | undefined,
	key: string | undefined
): FieldOptions => ({
	...fieldOptions,
	...(fieldOptions?.columns && {
		columns: [STATUS, ...fieldOptions.columns.filter((c) => c !== STATUS)]
	}),
	compare: key === undefined ? undefined : { by: key }
});

/** Gives the headings of the Change column, and of columns only one side has or no rule compares: they say so. */
export const diffLabels = (
	diff: TableDiff,
	format: FormatOptions
): Record<string, string> => ({
	[STATUS]: t('diff.status'),
	...Object.fromEntries(
		diff.columns
			.filter((c) => c.side !== 'both')
			.map((c) => [
				c.name,
				t(c.side === 'added' ? 'diff.columnAdded' : 'diff.columnRemoved', {
					column: keyLabel(c.name, format)
				})
			])
	),
	...Object.fromEntries(
		diff.notCompared.map((c) => [
			c,
			t('compare.columnNotCompared', { column: keyLabel(c, format) })
		])
	)
});
