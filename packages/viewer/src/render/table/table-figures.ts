/*
 * Works out what a table counts: the filters its options open it with, its totals and its groups. Plain
 * functions that the table (RowView, GroupedTable) and the agents' report (report.ts) both call,
 * so the report quotes what the page shows.
 */
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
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
import { isEmpty, order } from '@arbitrary-ui/core/infer/guards';
import {
	currencyIn,
	moneyOf,
	statesCurrency
} from '@arbitrary-ui/core/infer/values/money';
import {
	columnKey,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	aggregate,
	amountReader,
	commonFields,
	groupRows,
	inOneUnit,
	GROUP_ROWS,
	leftOutOf,
	textDecimalsOf,
	totalSampleOf,
	type Aggregate,
	type ColumnKind,
	type ColumnReads,
	type LeftOut,
	sampleOf
} from '@arbitrary-ui/core/infer/table';
import {
	byUnit,
	unitName,
	type UnitBeside
} from '@arbitrary-ui/core/infer/values/unit-beside';
import {
	formatDerived,
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/** Builds the filters the column options open the table with. */
export function filtersFromOptions(
	columns: readonly ColumnKey[],
	rows: Row[],
	optionsOf: (c: ColumnKey) => FieldOptions | undefined,
	kindOf: (c: ColumnKey) => ColumnKind,
	locale?: string
): Map<ColumnKey, ColumnFilter> {
	const out = new Map<ColumnKey, ColumnFilter>();
	for (const c of columns) {
		const o = optionsOf(c);
		const f =
			o?.filter
			&& filterFromOption(o.filter, kindOf(c), () =>
				columnValueKeys(rows, c, o.title, locale)
			);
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
	if (moneyCurrencies(of, c, fieldOptions).size > 1) return true;
	const probe = 1;
	// Only rows state a currency the column as a whole doesn't share; the probe is no amount.
	const shared = formatValue(c, probe, commonFields(of), format, fieldOptions);
	const first = formatValue(c, probe, of[0].cells, format, fieldOptions);
	return first.kind === 'money' && shared.kind !== 'money';
}

/**
 * Collects the currencies of column `c`'s amounts that state one (`{ amount, currency }`, `$9.50`), stopping at the
 * second: the cells carry their currency, which no field beside them states. A number beside them in an item that
 * names no currency is in none (`''`): it isn't theirs.
 */
function moneyCurrencies(
	rows: Row[],
	c: ColumnKey,
	fieldOptions: FieldOptions | undefined
): Set<string> {
	const out = new Set<string>();
	for (const { cells } of rows) {
		if (statesCurrency(cells[c], fieldOptions))
			out.add(currencyIn(c, cells, fieldOptions) ?? '');
		if (out.size > 1) return out;
	}
	const bare = ({ cells }: Row) =>
		typeof cells[c] === 'number' && !currencyIn(c, cells, fieldOptions);
	return out.size && rows.some(bare) ? out.add('') : out;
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

/** Tells whether column `c`'s numbers state units beside them that don't convert into one: no bar or shade compares them. */
export const mixesUnits = (
	c: ColumnKey,
	of: Row[],
	{ units }: ColumnReads
): boolean => !!units && byUnit(of, c, units).length > 1;

/**
 * Splits rows whose numbers state their unit beside them by the unit their figures count in, the numbers brought to it;
 * undefined for a column of no such numbers. All of one unit are one part, which has no name.
 */
export function unitSplit(
	c: ColumnKey,
	of: Row[],
	reads: ColumnReads
): Part[] | undefined {
	const { units } = reads;
	if (!units) return undefined;
	const rows = inOneUnit(of, c, reads);
	const parts = byUnit(of, c, units);
	if (parts.length < 2) return [{ currency: '', rows, unit: parts[0]?.unit }];
	return parts.map(({ unit }) => ({
		currency: unitName(unit),
		// An empty cell counts among those of its row's unit.
		rows: rows.filter((r) => units(r.cells)?.unit === unit?.unit),
		unit
	}));
}

/** Holds rows whose amounts of a column share a currency, or a unit their numbers are brought to. */
interface Part {
	/** Names the currency or the unit; empty where there is one alone, or none. */
	currency: string;
	rows: Row[];
	unit?: UnitBeside;
}

/** Splits rows into those one scale can hold: by currency, or by the unit beside each number, brought to it. */
export const chartParts = (
	c: ColumnKey,
	rows: Row[],
	reads: ColumnReads,
	mixedMoney: boolean,
	fieldOptions: FieldOptions | undefined
): Part[] =>
	unitSplit(c, rows, reads)
	?? (mixedMoney
		? byCurrency(rows, c, fieldOptions)
		: [{ currency: '', rows }]);

/** Builds what writes a figure over a part's rows as their column's cells show, with the unit beside them. */
export function figureWriter(
	c: ColumnKey,
	{ rows, unit }: Pick<Part, 'rows' | 'unit'>,
	reads: ColumnReads,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): (n: number) => string {
	const options = unit ? unit.options(fieldOptions) : fieldOptions;
	const shared = commonFields(rows);
	const sample = sampleOf(rows, c, reads);
	return (n) => {
		const { text } = formatDerived(c, n, sample, shared, format, options);
		return unit?.label === undefined ? text : `${text} ${unit.label}`;
	};
}

/** Holds a total as text, and what it counts in. */
interface TotalText {
	text: string;
	/** Holds each currency's or unit's own total by its name, where the rows' don't add up. */
	mixed?: Record<string, unknown>;
	/** Says what `mixed` is by. */
	per?: 'currency' | 'unit';
	/** Names the unit the rows state beside their numbers, which the total is in. */
	unit?: string;
}

/**
 * Writes a total `v` of column `c` for the footer. `rows` are the rows it is over, `shared`
 * their commonFields, `reads` what reads the column's cells. A money total over rows in several currencies is worked out and written once
 * per currency, `mixed` holding each currency's by its code: amounts in different currencies don't
 * add up.
 */
export function totalText(
	c: ColumnKey,
	fn: Aggregate,
	v: unknown,
	rows: Row[],
	reads: ColumnReads,
	shared: Record<string, unknown>,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): TotalText {
	if (fn === 'count' || fn === 'distinct')
		return { text: formatValue('count', v, undefined, format).text };
	if (reads.units)
		return unitTotalText(c, fn, v, rows, reads, format, fieldOptions);
	// Money objects carry their currency, so a figure over them in one currency is in it; as their
	// cells, it takes only the decimals and the multiplier from the options.
	const objects = moneyCurrencies(rows, c, fieldOptions);
	// Prices of plain digits as text show no currency in their figure, which reads as a number.
	const digits =
		typeof v !== 'object'
		&& !totalSampleOf(rows, c, reads)
		&& rows.some((r) => typeof r.cells[c] === 'string')
		&& mixesCurrencies(c, rows, format, fieldOptions);
	const options =
		objects.size === 1
			? {
					decimals: fieldOptions?.decimals,
					multiplier: fieldOptions?.multiplier ?? reads.amounts?.cents,
					maxDecimals: fieldOptions?.maxDecimals,
					currency: [...objects][0]
				}
			: fieldOptions;
	// In the kind and scale its cells settled on, not guessed again from the total's size.
	const shown = (o: FieldOptions | undefined, figure = v) =>
		typeof figure === 'number'
			? formatDerived(
					c,
					figure,
					totalSampleOf(rows, c, reads),
					shared,
					format,
					o
				)
			: formatValue(c, figure, shared, format, o);
	let f = shown(options);
	// Amounts in a column that stays text, as one cell isn't a number: the decimals they are written with.
	const decimals =
		typeof v === 'number'
		&& options?.decimals === undefined
		&& (f.kind === 'number' || f.kind === 'money')
			? textDecimalsOf(rows, c, reads)
			: undefined;
	if (decimals !== undefined) f = shown({ ...options, decimals });
	// A money total formats differently with the first row's currency than with the shared fields only when
	// rows disagree on currency. A lowest or highest cell written as text goes by its amount.
	const amount = typeof v === 'string' ? amountReader(reads)(v) : undefined;
	const alone = amount === undefined ? f : shown(options, amount);
	const alike = () =>
		alone.kind !== 'money'
		|| formatValue(c, amount ?? v, rows[0]?.cells, format, options).text
			=== alone.text;
	if (!digits && objects.size < 2 && alike()) return { text: f.text };
	const parts = byCurrency(rows, c, fieldOptions);
	if (parts.length < 2) return { text: f.text };
	const value: Record<string, unknown> = {};
	const texts: string[] = [];
	for (const part of parts) {
		const each = aggregate(part.rows, c, fn, reads);
		if (each === undefined) continue;
		setOwn(value, part.currency, each);
		texts.push(
			totalText(
				c,
				fn,
				each,
				part.rows,
				reads,
				commonFields(part.rows),
				format,
				fieldOptions
			).text
		);
	}
	return { text: texts.join(' · '), mixed: value, per: 'currency' };
}

/**
 * Writes a total of a column whose rows each state their unit: in that unit, or one for each where they don't convert
 * into one another.
 */
function unitTotalText(
	c: ColumnKey,
	fn: Aggregate,
	v: unknown,
	rows: Row[],
	{ units, ...reads }: ColumnReads,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): TotalText {
	const parts = byUnit(rows, c, units!);
	const value: Record<string, unknown> = {};
	const texts: string[] = [];
	for (const { unit, rows: of } of parts) {
		const each =
			parts.length === 1 ? v : aggregate(of, c, fn, { ...reads, units });
		if (each === undefined) continue;
		setOwn(value, unit?.unit ?? '', each);
		const options = unit ? unit.options(fieldOptions) : fieldOptions;
		const { text } = totalText(
			c,
			fn,
			each,
			of,
			reads,
			commonFields(of),
			format,
			options
		);
		texts.push(unit?.label === undefined ? text : `${text} ${unit.label}`);
	}
	const text = texts.join(' · ');
	if (texts.length > 1) return { text, mixed: value, per: 'unit' };
	return { text, ...(parts[0]?.unit && { unit: parts[0].unit.unit }) };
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
 * `fieldOptions`: the group column's. `readsOf`: what reads a column's cells. Its figures are exact: groupAverageText
 * rounds one to show.
 */
export function groupedRows(
	rows: Row[],
	group: ColumnKey,
	aggs: [ColumnKey, Aggregate][],
	bucket: DateBucket | undefined,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined,
	readsOf: (c: ColumnKey) => ColumnReads
) {
	const timeOf = shownTimes(group, format, fieldOptions);
	return groupRows(
		rows,
		group,
		aggs,
		(c) => readsOf(columnKey(c)),
		bucket && {
			key: (v) => {
				const time = timeOf(v);
				return time === undefined ? undefined : periodKey(time, bucket);
			},
			label: (k) => bucketLabel(k, bucket, format.locale),
			none: t('group.noDate')
		}
	);
}

/** Says how a table's columns show: their options, and what reads their cells. */
interface ColumnLook {
	format: FormatOptions;
	optionsOf: (c: ColumnKey) => FieldOptions | undefined;
	readsOf: (c: ColumnKey) => ColumnReads;
}

/** Gives the items of a group (one of groupedRows' rows) as rows. */
const itemsOfGroup = (group: Row): Row[] =>
	(group.cells[GROUP_ROWS] as Record<string, unknown>[]).map((cells, i) => ({
		key: i,
		cells
	}));

/** Lists the totals a division may leave more decimals in than the values have. */
const DIVIDED: ReadonlySet<Aggregate> = new Set([
	'avg',
	'median',
	'stdev',
	'p90',
	'p95',
	'p99'
]);

/**
 * Writes a group's average of a column, or another figure a division gives, rounded as the footer rounds it. Undefined
 * for any other figure, and for one over no amounts.
 */
export function groupAverageText(
	group: Row,
	c: ColumnKey,
	fn: Aggregate,
	{ format, optionsOf, readsOf }: ColumnLook
): string | undefined {
	const cell = group.cells[c];
	const v = moneyOf(cell)?.amount ?? cell;
	if (!DIVIDED.has(fn) || typeof v !== 'number') return undefined;
	const items = itemsOfGroup(group);
	return totalText(
		c,
		fn,
		v,
		items,
		readsOf(c),
		commonFields(items),
		format,
		optionsOf(c)
	).text;
}

/**
 * Finds, by group (groupedRows' rows) and column, what each figure leaves out of its group's cells, with
 * the figure as shown: `—` where it counts none.
 */
export function groupFiguresLeftOut(
	groups: Row[],
	aggs: [ColumnKey, Aggregate][],
	{ format, optionsOf, readsOf }: ColumnLook
): Map<
	Row['key'],
	Map<ColumnKey, { fn: Aggregate; text: string; leftOut: LeftOut }>
> {
	const out = new Map<
		Row['key'],
		Map<ColumnKey, { fn: Aggregate; text: string; leftOut: LeftOut }>
	>();
	const read = aggs.map(([c, fn]) => [c, fn, readsOf(c)] as const);
	for (const r of groups) {
		const members = itemsOfGroup(r);
		for (const [c, fn, reads] of read) {
			const leftOut = leftOutOf(members, c, fn, reads);
			if (!leftOut) continue;
			const v = aggregate(members, c, fn, reads);
			const text =
				v === undefined
					? '—'
					: totalText(
							c,
							fn,
							v,
							members,
							reads,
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

/** Holds a group's figure over a column whose amounts are in several currencies, or state their unit beside them. */
export interface CurrencyFigure {
	/** Writes it as the footer does, one per currency: `€64.00 · $26.00`. */
	text: string;
	/** Holds each currency's figure by its code. */
	value: Record<string, unknown>;
	/** Tells that the group itself has several, and of what: its cell holds the raw figure, which adds them up. */
	several?: 'currency' | 'unit';
	/** Says its number counts in a unit its cell doesn't show. */
	inUnit?: true;
}

/**
 * Finds, by group (groupedRows' rows) and column, each figure of a money column whose items are in several
 * currencies. A group in one of them has its own too: beside the others, its number alone doesn't say of what.
 * `aggs`: the figures of those columns.
 */
export function groupFiguresPerCurrency(
	groups: Row[],
	aggs: [ColumnKey, Aggregate][],
	{ format, optionsOf, readsOf }: ColumnLook
): Map<Row['key'], Map<ColumnKey, CurrencyFigure>> {
	const out = new Map<Row['key'], Map<ColumnKey, CurrencyFigure>>();
	const amounts = aggs
		.filter(([, fn]) => fn !== 'count' && fn !== 'distinct')
		.map(([c, fn]) => [c, fn, readsOf(c)] as const);
	if (!amounts.length) return out;
	for (const r of groups) {
		const members = itemsOfGroup(r);
		const shared = commonFields(members);
		for (const [c, fn, reads] of amounts) {
			const cell = r.cells[c];
			const v = moneyOf(cell)?.amount ?? cell;
			if (typeof v !== 'number' && typeof v !== 'string') continue;
			const { text, mixed, per, unit } = totalText(
				c,
				fn,
				v,
				members,
				reads,
				shared,
				format,
				optionsOf(c)
			);
			const [first] = byCurrency(
				members.filter((m) => !isEmpty(m.cells[c])),
				c,
				optionsOf(c)
			);
			let figures = out.get(r.key);
			if (!figures) out.set(r.key, (figures = new Map()));
			figures.set(c, {
				text,
				value: mixed ?? { [unit ?? first?.currency ?? '']: v },
				...(per && { several: per }),
				...(unit && { inUnit: true as const })
			});
		}
	}
	return out;
}
