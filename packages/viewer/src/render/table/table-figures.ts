/*
 * Works out what a table counts: the filters its options open it with, its totals and its groups. Plain
 * functions that the table (RowView, GroupedTable) and the agents' report (report.ts) both call,
 * so the report quotes what the page shows.
 */
import {
	bucketLabel,
	periodKey,
	pickBucket,
	type DateBucket
} from '@arbitrary-ui/core/infer/shapes/buckets';
import { shownTimes } from '@arbitrary-ui/core/infer/values/shown-time';
import {
	columnValueKeys,
	filterFromOption,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { order } from '@arbitrary-ui/core/infer/guards';
import { currencyIn, moneyOf } from '@arbitrary-ui/core/infer/values/money';
import {
	columnKey,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	aggregate,
	commonFields,
	groupRows,
	GROUP_ROWS,
	leftOutOf,
	textDecimalsOf,
	totalSampleOf,
	type Aggregate,
	type ColumnKind,
	type LeftOut
} from '@arbitrary-ui/core/infer/table';
import type { DateReader } from '@arbitrary-ui/core/infer/values/dates';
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
 * Tells whether column `c` holds money whose rows `of` don't share one currency, so its sums would add
 * unlike amounts. Judged on the rows that are summed: filtered to EUR, a column of mixed currencies
 * sums plainly.
 */
export function mixesCurrencies(
	c: ColumnKey,
	of: Row[],
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): boolean {
	if (of.length === 0) return false;
	if (moneyCurrencies(of, c).size > 1) return true;
	const probe = 1;
	// Only rows state a currency the column as a whole doesn't share; the probe is no amount.
	const shared = formatValue(c, probe, commonFields(of), format, fieldOptions);
	const first = formatValue(c, probe, of[0].cells, format, fieldOptions);
	return first.kind === 'money' && shared.kind !== 'money';
}

/**
 * Collects the currencies of column `c`'s money objects (`{ amount, currency }`), stopping at the
 * second: the cells carry their currency, which no field beside them states.
 */
function moneyCurrencies(rows: Row[], c: ColumnKey): Set<string> {
	const out = new Set<string>();
	for (const r of rows) {
		const m = moneyOf(r.cells[c]);
		if (m) out.add(m.currency);
		if (out.size > 1) break;
	}
	return out;
}

/** Splits rows by currency where column `c` holds money in several; else gives none. */
export const currencySplit = (
	c: ColumnKey,
	of: Row[],
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
) =>
	mixesCurrencies(c, of, format, fieldOptions)
		? byCurrency(of, c, fieldOptions)
		: undefined;

/**
 * Splits rows by the currency column `c`'s amounts are in, currencies in code order, rows naming
 * none last.
 */
export function byCurrency(
	rows: Row[],
	c: ColumnKey,
	fieldOptions: FieldOptions | undefined
): { currency: string; rows: Row[] }[] {
	const out = new Map<string, Row[]>();
	for (const r of rows) {
		const k = currencyIn(c, r.cells, fieldOptions) ?? '';
		const list = out.get(k);
		if (list) list.push(r);
		else out.set(k, [r]);
	}
	return [...out]
		.sort(([a], [b]) => Number(a === '') - Number(b === '') || order(a, b))
		.map(([currency, of]) => ({ currency, rows: of }));
}

/**
 * Writes a total `v` of column `c` for the footer. `rows` are the rows it is over, `shared`
 * their commonFields. A money total over rows in several currencies is worked out and written once
 * per currency, `mixed` holding each currency's by its code: amounts in different currencies don't
 * add up.
 */
export function totalText(
	c: ColumnKey,
	fn: Aggregate,
	v: unknown,
	rows: Row[],
	shared: Record<string, unknown>,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): { text: string; mixed?: Record<string, unknown> } {
	if (fn === 'count' || fn === 'distinct')
		return { text: formatValue('count', v, undefined, format).text };
	// Money objects carry their currency, so a figure over them in one currency is in it; as their
	// cells, it takes only the decimals and the multiplier from the options.
	const objects = moneyCurrencies(rows, c);
	const options =
		objects.size === 1
			? {
					decimals: fieldOptions?.decimals,
					multiplier: fieldOptions?.multiplier,
					currency: [...objects][0]
				}
			: fieldOptions;
	// In the kind and scale its cells settled on, not guessed again from the total's size.
	const shown = (o: FieldOptions | undefined) =>
		typeof v === 'number'
			? formatDerived(c, v, totalSampleOf(rows, c), shared, format, o)
			: formatValue(c, v, shared, format, o);
	let f = shown(options);
	// Amounts in a column that stays text, as one cell isn't a number: the decimals they are written with.
	const decimals =
		typeof v === 'number'
		&& options?.decimals === undefined
		&& (f.kind === 'number' || f.kind === 'money')
			? textDecimalsOf(rows, c)
			: undefined;
	if (decimals !== undefined) f = shown({ ...options, decimals });
	// A money total formats differently with the first row's currency than with the shared
	// fields only when rows disagree on currency.
	const first = rows[0] && formatValue(c, v, rows[0].cells, format, options);
	if (objects.size < 2 && (f.kind !== 'money' || first?.text === f.text))
		return { text: f.text };
	const parts = byCurrency(rows, c, fieldOptions);
	if (parts.length < 2) return { text: f.text };
	const value: Record<string, unknown> = {};
	const texts: string[] = [];
	for (const part of parts) {
		const each = aggregate(part.rows, c, fn);
		if (each === undefined) continue;
		value[part.currency] = each;
		texts.push(
			totalText(
				c,
				fn,
				each,
				part.rows,
				commonFields(part.rows),
				format,
				fieldOptions
			).text
		);
	}
	return { text: texts.join(' · '), mixed: value };
}

/**
 * Picks the period a date column groups by: the one asked for, else one picked from the dates' span.
 * Returns none for `exact` or a column that isn't dates: by exact timestamp, every row is its own group.
 */
export function groupBucket(
	rows: Row[],
	group: ColumnKey,
	period: DateBucket | 'exact' | undefined,
	isDate: boolean,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): DateBucket | undefined {
	if (period === 'exact' || !isDate) return undefined;
	if (period) return period;
	const timeOf = shownTimes(group, format, fieldOptions);
	return pickBucket(rows.flatMap((r) => timeOf(r.cells[group]) ?? []));
}

/**
 * Groups the rows by `group`'s value, or when there is a `bucket` by the period its cells show.
 * `fieldOptions`: the group column's. `datesOf`: the reader of a column of dates.
 */
export function groupedRows(
	rows: Row[],
	group: ColumnKey,
	aggs: [ColumnKey, Aggregate][],
	bucket: DateBucket | undefined,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined,
	datesOf: (c: ColumnKey) => DateReader | undefined
) {
	const timeOf = shownTimes(group, format, fieldOptions);
	return groupRows(
		rows,
		group,
		aggs,
		bucket && {
			key: (v) => {
				const time = timeOf(v);
				return time === undefined ? undefined : periodKey(time, bucket);
			},
			label: (k) => bucketLabel(k, bucket, format.locale)
		},
		(c) => datesOf(columnKey(c))
	);
}

/** Gives the items of a group (one of groupedRows' rows) as rows. */
const itemsOfGroup = (group: Row): Row[] =>
	(group.cells[GROUP_ROWS] as Record<string, unknown>[]).map((cells, i) => ({
		key: i,
		cells
	}));

/**
 * Finds, by group (groupedRows' rows) and column, what each figure leaves out of its group's cells, with
 * the figure as shown: `—` where it counts none.
 */
export function groupFiguresLeftOut(
	groups: Row[],
	aggs: [ColumnKey, Aggregate][],
	format: FormatOptions,
	optionsOf: (c: ColumnKey) => FieldOptions | undefined,
	datesOf: (c: ColumnKey) => DateReader | undefined
): Map<
	Row['key'],
	Map<ColumnKey, { fn: Aggregate; text: string; leftOut: LeftOut }>
> {
	const out = new Map<
		Row['key'],
		Map<ColumnKey, { fn: Aggregate; text: string; leftOut: LeftOut }>
	>();
	for (const r of groups) {
		const members = itemsOfGroup(r);
		for (const [c, fn] of aggs) {
			const leftOut = leftOutOf(members, c, fn, datesOf(c));
			if (!leftOut) continue;
			const v = aggregate(members, c, fn, datesOf(c));
			const text =
				v === undefined
					? '—'
					: totalText(
							c,
							fn,
							v,
							members,
							commonFields(members),
							format,
							optionsOf(c)
						).text;
			let figures = out.get(r.key);
			if (!figures) out.set(r.key, (figures = new Map()));
			figures.set(c, { fn, text, leftOut });
		}
	}
	return out;
}

/**
 * Writes, by group (groupedRows' rows) and column, each figure over amounts in several currencies as
 * the footer writes it, one per currency: the group's cell holds the raw figure, which adds them up.
 * `aggs`: the figures of money columns that may mix currencies.
 */
export function groupFiguresPerCurrency(
	groups: Row[],
	aggs: [ColumnKey, Aggregate][],
	format: FormatOptions,
	optionsOf: (c: ColumnKey) => FieldOptions | undefined
): Map<Row['key'], Map<ColumnKey, string>> {
	const out = new Map<Row['key'], Map<ColumnKey, string>>();
	const amounts = aggs.filter(([, fn]) => fn !== 'count' && fn !== 'distinct');
	if (!amounts.length) return out;
	for (const r of groups) {
		const members = itemsOfGroup(r);
		const shared = commonFields(members);
		for (const [c, fn] of amounts) {
			const v = r.cells[c];
			if (typeof v !== 'number') continue;
			const total = totalText(c, fn, v, members, shared, format, optionsOf(c));
			if (!total.mixed) continue;
			let texts = out.get(r.key);
			if (!texts) out.set(r.key, (texts = new Map()));
			texts.set(c, total.text);
		}
	}
	return out;
}
