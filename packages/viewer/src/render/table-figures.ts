/*
 * Works out what a table counts: the filters its options open it with, its totals and its groups. Plain
 * functions that the table (RowView, GroupedTable) and the agents' report (report.ts) both call,
 * so the report quotes what the page shows.
 */
import {
	bucketKey,
	bucketLabel,
	pickBucket,
	type DateBucket
} from '@arbitrary-ui/core/infer/buckets';
import { toDate } from '@arbitrary-ui/core/infer/dates';
import {
	columnValueKeys,
	filterFromOption,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
import {
	groupRows,
	sampleOf,
	type Aggregate,
	type ColumnKind
} from '@arbitrary-ui/core/infer/table';
import {
	formatDerived,
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';

/** Builds the filters the column options open the table with. */
export function filtersFromOptions(
	columns: readonly ColumnKey[],
	rows: Row[],
	optionsOf: (c: ColumnKey) => FieldOptions | undefined,
	kindOf: (c: ColumnKey) => ColumnKind
): Map<ColumnKey, ColumnFilter> {
	const out = new Map<ColumnKey, ColumnFilter>();
	for (const c of columns) {
		const h = optionsOf(c)?.filter;
		const f =
			h && filterFromOption(h, kindOf(c), () => columnValueKeys(rows, c));
		if (f) out.set(c, f);
	}
	return out;
}

/** Lists the columns that have a total, with it. */
export const aggregatedColumns = (
	columns: readonly ColumnKey[],
	aggregateOf: (c: ColumnKey) => Aggregate | null | undefined
): [ColumnKey, Aggregate][] =>
	columns.flatMap((c) => {
		const fn = aggregateOf(c);
		return fn ? [[c, fn] as [ColumnKey, Aggregate]] : [];
	});

/**
 * Writes a total `v` of column `c` as the footer writes it. `rows` are the rows it is over, `shared`
 * their commonFields. `mixed`: a money total over rows in more than one currency, not one amount.
 */
export function totalText(
	c: ColumnKey,
	fn: Aggregate,
	v: unknown,
	rows: Row[],
	shared: Record<string, unknown>,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): { text: string; mixed?: boolean } {
	if (fn === 'count' || fn === 'distinct')
		return { text: formatValue('count', v, undefined, format).text };
	// In the kind and scale its cells settled on, not guessed again from the total's size.
	const f =
		typeof v === 'number'
			? formatDerived(c, v, sampleOf(rows, c), shared, format, fieldOptions)
			: formatValue(c, v, shared, format, fieldOptions);
	// A money total formats differently with the first row's currency than with the shared
	// fields only when rows disagree on currency.
	const first =
		rows[0] && formatValue(c, v, rows[0].cells, format, fieldOptions);
	return { text: f.text, mixed: f.kind === 'money' && first?.text !== f.text };
}

/**
 * Picks the period a date column groups by: the one asked for, else one picked from the dates' span.
 * Returns none for `exact` or a column that isn't dates: by exact timestamp, every row is its own group.
 */
export function groupBucket(
	rows: Row[],
	group: ColumnKey,
	period: DateBucket | 'exact' | undefined,
	isDate: boolean
): DateBucket | undefined {
	if (period === 'exact' || !isDate) return undefined;
	return (
		period ?? pickBucket(rows.flatMap((r) => toDate(r.cells[group]) ?? []))
	);
}

/** Groups the rows by `group`'s value, or by its period when there is a `bucket`. */
export const groupedRows = (
	rows: Row[],
	group: ColumnKey,
	aggs: [ColumnKey, Aggregate][],
	bucket: DateBucket | undefined,
	format: FormatOptions
) =>
	groupRows(
		rows,
		group,
		aggs,
		bucket && {
			key: (v) => {
				const d = toDate(v);
				return d && bucketKey(d, bucket, format.timeZone);
			},
			label: (k) => bucketLabel(k, bucket, format.locale)
		}
	);
