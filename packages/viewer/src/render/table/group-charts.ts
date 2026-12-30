import { columnType } from '@arbitrary-ui/core/infer/column-type';
import {
	splitCandidates,
	stackBars,
	type Bar,
	type Stack
} from '@arbitrary-ui/core/infer/shapes/bars';
import {
	periodKey,
	periodSpan,
	type DateBucket
} from '@arbitrary-ui/core/infer/shapes/buckets';
import { shownTimes } from '@arbitrary-ui/core/infer/values/shown-time';
import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import { sumOfAmounts } from '@arbitrary-ui/core/infer/exact-sum';
import {
	currencyMeasure,
	unitMeasure,
	type ChartKind,
	type FieldOptions
} from '@arbitrary-ui/core/infer/aui';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import { inSentence } from '@arbitrary-ui/core/infer/keys';
import {
	currencyIn,
	moneyOf,
	statesCurrency
} from '@arbitrary-ui/core/infer/values/money';
import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
import {
	aggregate,
	amountReader,
	readsForChart,
	commonFields,
	GROUP_COUNT,
	GROUP_ROWS,
	leftOutOf,
	totalSampleOf,
	type Aggregate,
	type ColumnReads,
	inOneUnit,
	rowNumber
} from '@arbitrary-ui/core/infer/table';
import {
	formatDerived,
	formatValue,
	type FormatOptions,
	type Sample
} from '@arbitrary-ui/core/infer/values';
import { spread } from '@arbitrary-ui/core/infer/shapes/spread';
import { foldSlices, type Slice } from '../charts/pie-slices';
import { byCurrency } from './table-figures';
import {
	byUnit,
	type UnitBeside,
	unitName
} from '@arbitrary-ui/core/infer/values/unit-beside';
import { captionCounted } from './table-view';

/** Holds what a grouped table's charts are drawn from. */
export interface GroupChartInputs {
	group: ColumnKey;
	/** Holds every row, for what the bars can stack by. */
	rows: Row[];
	/** Holds the rows on show: the ones in the groups. */
	filtered: Row[];
	columns: ColumnKey[];
	/** Holds the groups, one row each, as `groupedRows` makes them. */
	groups: Row[];
	/** Holds the period a date column groups by; none for any other grouping. */
	bucket: DateBucket | undefined;
	aggregateOf: (c: ColumnKey) => Aggregate | null | undefined;
	labelOf: (c: ColumnKey) => string;
	optionsOf: (c: string) => FieldOptions | undefined;
	/** Names the column a converted one's amounts come from. */
	sourceOf?: (c: ColumnKey) => string | undefined;
	mixedMoney: (c: ColumnKey) => boolean;
	format: FormatOptions;
	/** Writes a count the way the reader's locale does. */
	count: (n: number) => string;
}

/**
 * Describes what a chart measures: a column's amounts, or one currency's of them where the column
 * holds several (`currency`), as €100 and ¥100 don't add up. `shared`: the fields its rows share.
 */
export interface Measured {
	key: ColumnKey;
	label: string;
	column: ColumnKey;
	currency?: string;
	/** Names the unit its numbers alone are measured in, where fields beside them state several; empty for those of none. */
	unit?: string;
	shared: Record<string, unknown>;
}

/** Holds what the rows on show share, and each column's split by currency, once per inputs. */
interface Splits {
	shared: Record<string, unknown>;
	/** Holds what reads each measured column's cells as they show. */
	reads: Map<ColumnKey, ColumnReads>;
	/** Holds one of each measured column's numbers, which its figures are written like (formatDerived). */
	samples: Map<ColumnKey, Sample | undefined>;
	/** Holds the unit a measured column's figures count in, where the rows state it beside their numbers. */
	units: Map<string, UnitBeside | undefined>;
	byColumn: Map<
		ColumnKey,
		{ currency: string; shared: Record<string, unknown> }[] | undefined
	>;
}

/**
 * Remembers the splits per inputs: the number columns and the measures list the same columns, and
 * each split goes over every row on show.
 */
const splitsMade = new WeakMap<GroupChartInputs, Splits>();

function currencySplits(i: GroupChartInputs): Splits {
	let s = splitsMade.get(i);
	if (!s) {
		s = {
			shared: commonFields(i.filtered),
			reads: new Map(),
			samples: new Map(),
			units: new Map(),
			byColumn: new Map()
		};
		splitsMade.set(i, s);
	}
	return s;
}

/** Gives what reads column `c`'s cells as they show, for a chart over the rows on show: its bars share one kind. */
function readsOf(i: GroupChartInputs, c: ColumnKey): ColumnReads {
	const { reads } = currencySplits(i);
	let found = reads.get(c);
	if (!found)
		reads.set(
			c,
			(found = {
				...readsForChart(
					columnType(i.rows, c, i.optionsOf(c)).reads,
					i.filtered,
					c
				),
				source: i.sourceOf?.(c)
			})
		);
	return found;
}

/** Gives what reads the cells a measure is over: those in its currency are of one kind already. */
const readsIn = (i: GroupChartInputs, m: Measured): ColumnReads => {
	const reads = readsOf(i, m.column);
	return m.currency === undefined || !reads.looks?.counts
		? reads
		: { ...reads, looks: { fieldOptions: reads.looks.fieldOptions } };
};

/** Finds the unit a measure's numbers on show count in, where fields beside them state it. */
function unitFor(i: GroupChartInputs, m: Measured): UnitBeside | undefined {
	const { units } = currencySplits(i);
	if (!units.has(m.key)) {
		const parts = unitParts(i, m.column);
		const part =
			m.unit === undefined && parts.length === 1
				? parts[0]
				: parts.find((p) => unitName(p.unit) === m.unit);
		units.set(m.key, part?.unit);
	}
	return units.get(m.key);
}

/** Splits the rows on show by the unit beside column `c`'s numbers; none for a column of no such numbers. */
function unitParts(i: GroupChartInputs, c: ColumnKey) {
	const { units } = readsOf(i, c);
	return units ? byUnit(i.filtered, c, units) : [];
}

/** Tells which items a measure is over: those in its currency, or its unit, if it has one. */
function measures(
	i: GroupChartInputs,
	m: Measured
): (cells: Record<string, unknown>) => boolean {
	if (m.unit !== undefined) {
		const { units } = readsOf(i, m.column);
		return (cells) => unitName(units?.(cells)) === m.unit;
	}
	if (m.currency === undefined) return () => true;
	const options = i.optionsOf(m.column);
	return (cells) => currencyIn(m.column, cells, options) === m.currency;
}

/** Reads an amount of column `c` as its cell shows it. */
const amountOf = (i: GroupChartInputs, c: ColumnKey, v: unknown) =>
	amountReader(readsOf(i, c))(v);

/** Tells whether column `c` holds numbers alone, or some amounts: what a chart can measure. */
const holdsAmounts = (i: GroupChartInputs, c: ColumnKey): boolean =>
	columnType(i.rows, c, i.optionsOf(c)).offers.includes('measure')
	|| (i.rows.some((r) => typeof r.cells[c] === 'number')
		&& i.rows.every(
			(r) => r.cells[c] == null || typeof r.cells[c] === 'number'
		));

/** Finds what column `c`'s figures are written like, as the footer does (totalSampleOf). */
function sampleFor(i: GroupChartInputs, c: ColumnKey): Sample | undefined {
	const { samples } = currencySplits(i);
	if (!samples.has(c)) {
		const found = totalSampleOf(i.filtered, c, readsOf(i, c));
		let precise: ReturnType<NonNullable<Sample['precise']>> | null = null;
		samples.set(
			c,
			found && {
				...found,
				// Every row is read for it, and a chart writes many figures.
				precise: () =>
					precise === null ? (precise = found.precise?.()) : precise
			}
		);
	}
	return samples.get(c);
}

/** Splits column `c`'s rows on show by currency where it holds several, each part with its shared fields. */
function splitOf(i: GroupChartInputs, c: ColumnKey) {
	const s = currencySplits(i);
	if (!s.byColumn.has(c))
		s.byColumn.set(
			c,
			i.mixedMoney(c)
				? byCurrency(i.filtered, c, i.optionsOf(c)).map((p) => ({
						currency: p.currency,
						shared: p.currency ? commonFields(p.rows) : s.shared
					}))
				: undefined
		);
	return { shared: s.shared, parts: s.byColumn.get(c) };
}

/** Lists a column as a measure, or one per currency where its amounts are in several. */
function measuredOf(
	i: GroupChartInputs,
	c: ColumnKey,
	label: (column: string) => string
): Measured[] {
	const { shared, parts } = splitOf(i, c);
	const plain = i.labelOf(c);
	const inUnits = unitParts(i, c);
	if (inUnits.length > 1)
		return inUnits.map(({ unit, rows }): Measured => {
			const name = unitName(unit);
			return {
				key: name ? unitMeasure(c, name) : c,
				label: name
					? t('table.inCurrency', { measure: label(plain), currency: name })
					: label(plain),
				column: c,
				unit: name,
				shared: commonFields(rows)
			};
		});
	if (!parts) return [{ key: c, label: label(plain), column: c, shared }];
	return parts.map((p): Measured =>
		p.currency
			? {
					key: currencyMeasure(c, p.currency),
					label: t('table.inCurrency', {
						measure: label(plain),
						currency: p.currency
					}),
					column: c,
					currency: p.currency,
					shared: p.shared
				}
			: { key: c, label: label(plain), column: c, shared }
	);
}

/** Lists the rows' number columns: what a spread can show per group, and what the other charts sum. */
export function numberColumnsOf(i: GroupChartInputs): Measured[] {
	return i.columns
		.filter((c) => c !== i.group && holdsAmounts(i, c))
		.flatMap((c) => measuredOf(i, c, (column) => column));
}

/**
 * Lists count, plus the sum of every number column: the chart sums one whether or not the table
 * shows its total.
 */
export function measuresOf(
	i: GroupChartInputs,
	numberColumns: Measured[]
): Measured[] {
	return [
		{
			key: GROUP_COUNT,
			label: t('aggregate.count'),
			column: GROUP_COUNT,
			shared: currencySplits(i).shared
		},
		...i.columns
			.filter(
				(c) =>
					c !== i.group
					&& (i.aggregateOf(c) === 'sum'
						|| numberColumns.some((n) => n.column === c))
			)
			.flatMap((c) =>
				measuredOf(i, c, (column) => t('table.sumOf', { column }))
			)
	];
}

/** Finds the measure picked, or the first one of the column an option names. */
export const pickedMeasure = (list: Measured[], measure: ColumnKey) =>
	list.find((m) => m.key === measure) ?? list.find((m) => m.column === measure);

/** Tells what is drawn: a line runs over time, so grouped by anything else the same choice draws bars. */
export const drawnChart = (
	chart: ChartKind | undefined,
	bucket: DateBucket | undefined
): ChartKind | undefined => (chart === 'line' && !bucket ? 'bar' : chart);

/**
 * Lists the charts a grouped table offers, with their names: a line only over periods of time, a box
 * plot only where the items have a number column to spread.
 */
export function chartKinds(
	overTime: boolean,
	spreadable: boolean
): [ChartKind, string][] {
	return [
		['bar', t('group.bar')],
		['column', t('group.column')],
		...(overTime ? [['line', t('group.line')] as [ChartKind, string]] : []),
		['pie', t('group.pie')],
		['treemap', t('common.treemap')],
		...(spreadable
			? [['boxPlot', t('group.boxPlot')] as [ChartKind, string]]
			: [])
	];
}

/** Lists a group's members the measure counts: those of the kind the chart draws, where the cells are of several. */
function countedIn(
	i: GroupChartInputs,
	r: Row,
	m: Measured
): Record<string, unknown>[] {
	const counts =
		m.column === GROUP_COUNT ? undefined : readsIn(i, m).looks?.counts;
	const members = membersOf(i, r, m);
	return counts ? members.filter((cells) => counts({ cells })) : members;
}

/** Lists a group's members the measure is over: those in its currency, if it has one. */
export function membersOf(
	i: GroupChartInputs,
	r: Row,
	m: Measured
): Record<string, unknown>[] {
	const members = r.cells[GROUP_ROWS] as Record<string, unknown>[];
	return members.filter(measures(i, m));
}

/**
 * Gives a group's count, or its sum of a column: the table's total if it shows one, else added up
 * here, as is one currency's. NaN for one with nothing the chart counts, such as a percentage among amounts.
 */
export function measureOf(i: GroupChartInputs, r: Row, m: Measured): number {
	const key = m.column;
	if (key === GROUP_COUNT) return Number(r.cells[key]);
	const { amounts, looks, ...others } = readsIn(i, m);
	if (unitFor(i, m)) {
		const rows = membersOf(i, r, m).map((cells, n) => ({ key: n, cells }));
		const sum = aggregate(rows, key, 'sum', { amounts, looks, ...others });
		return Number(sum ?? (rows.length ? NaN : 0));
	}
	// The table's figure is of the kind most of the group's own cells have; the chart has one for all.
	if (
		!amounts
		&& !looks?.counts
		&& m.currency === undefined
		&& m.unit === undefined
		&& i.aggregateOf(key) === 'sum'
	)
		return amountOf(i, key, r.cells[key]) ?? NaN;
	const members = membersOf(i, r, m);
	const sum = sumOfAmounts(
		countedIn(i, r, m).map((x) =>
			amounts ? amounts.read(x[key]) : (moneyOf(x[key])?.amount ?? x[key])
		)
	);
	return Number(sum ?? (members.length ? NaN : 0));
}

/**
 * Writes a chart's measure as text: a count plainly, an amount the way its column shows it, beside
 * `cells`, or in the measure's currency.
 */
export function measureText(
	i: GroupChartInputs,
	m: Measured,
	n: number,
	cells: unknown
): string {
	if (m.column === GROUP_COUNT) return i.count(n);
	const label = unitFor(i, m)?.label;
	const text = Number.isNaN(n)
		? '—'
		: formatDerived(
				m.column,
				n,
				sampleFor(i, m.column),
				m.currency === undefined && m.unit === undefined ? cells : m.shared,
				i.format,
				statedIn(i, m)
			).text;
	return label === undefined ? text : `${text} ${label}`;
}

/**
 * Gives a measure's options, with the currency its amounts state (`{ amount, currency }`, `$9.50`):
 * no field beside an amount says it, so its figures would read as bare numbers.
 */
function statedIn(i: GroupChartInputs, m: Measured): FieldOptions | undefined {
	const options = i.optionsOf(m.column);
	const unit = unitFor(i, m);
	if (unit) return unit.options(options);
	const stated = i.filtered.find((r) =>
		statesCurrency(r.cells[m.column], options)
	);
	if (!stated) return options;
	return {
		decimals: options?.decimals,
		multiplier: options?.multiplier ?? readsIn(i, m).amounts?.cents,
		currency: m.currency ?? currencyIn(m.column, stated.cells, options)
	};
}

/** Writes a group's name: its value as its column shows it. */
export function groupLabel(i: GroupChartInputs, r: Row): string {
	const raw = r.cells[i.group];
	return isEmpty(raw)
		? t('common.empty')
		: formatValue(i.group, raw, r.cells, i.format, i.optionsOf(i.group)).text;
}

/** Finds a time in the period a group of dates is over; undefined for the group without a date. */
function timeOfGroup(i: GroupChartInputs, r: Row): number | undefined {
	if (isEmpty(r.cells[i.group])) return undefined;
	const members = r.cells[GROUP_ROWS] as Record<string, unknown>[];
	const timeOf = shownTimes(i.group, i.format, i.optionsOf(i.group));
	return timeOf(members[0]?.[i.group]);
}

/** Gives a chart what tells a group from the others: its name, its key, and the period it is over. */
function groupMark(i: GroupChartInputs, r: Row) {
	const time = i.bucket && timeOfGroup(i, r);
	return {
		label: groupLabel(i, r),
		key: groupFilterKey(i, r),
		...(i.bucket && time !== undefined && { span: periodSpan(time, i.bucket) })
	};
}

/** Gives the raw value key (or date bucket key) for filtering back to a group's rows; '' for the group without one. */
export function groupFilterKey(i: GroupChartInputs, r: Row): string {
	if (isEmpty(r.cells[i.group])) return '';
	if (i.bucket) {
		const time = timeOfGroup(i, r);
		return time === undefined ? '' : periodKey(time, i.bucket);
	}
	return String(r.key);
}

/** Caps how many groups without a value a caption names. */
const NAMED = 3;

/**
 * Adds to a chart's title how many of the cells it measures it counts, where it leaves some out, and the groups that
 * have no value for it.
 */
function counted(i: GroupChartInputs, m: Measured, title: string): string {
	if (m.column === GROUP_COUNT) return title;
	const over = measures(i, m);
	const rows = i.filtered.filter((r) => over(r.cells));
	const caption = captionCounted(
		title,
		leftOutOf(rows, m.column, 'sum', readsIn(i, m)),
		i.count
	);
	const without = i.groups.filter((r) => Number.isNaN(measureOf(i, r, m)));
	if (!without.length) return caption;
	const n = without.length;
	const said =
		n > NAMED
			? t('group.withoutValueCount', { count: n, n: i.count(n) })
			: t('group.withoutValue', {
					groups: listOf(
						without.map((r) => groupLabel(i, r)),
						'conjunction'
					)
				});
	return `${caption} · ${said}`;
}

/** Draws each group's spread of one number column: periods in time order, categories by median. */
export function spreadChartOf(i: GroupChartInputs, column: Measured) {
	const c = column.column;
	const reads = readsOf(i, c);
	const inUnit = reads.units && rowNumber(c, reads);
	const groups = i.groups.flatMap((r) => {
		const s = spread(
			countedIn(i, r, column).flatMap(
				(m) => (inUnit ? inUnit({ cells: m }) : amountOf(i, c, m[c])) ?? []
			)
		);
		return s
			? [{ label: groupLabel(i, r), key: groupFilterKey(i, r), spread: s }]
			: [];
	});
	if (!i.bucket) groups.sort((a, b) => b.spread.median - a.spread.median);
	return {
		groups,
		title: counted(
			i,
			column,
			t('group.chartTitle', {
				measure: column.label,
				group: inSentence(i.labelOf(i.group))
			})
		),
		format: (n: number) => measureText(i, column, n, column.shared)
	};
}

/** Lists each group's share of the measure, for a pie or a treemap, with the chart's title. */
export function sharesOf(
	i: GroupChartInputs,
	m: Measured
): { slices: Slice[]; title: string } {
	return {
		slices: i.groups.flatMap((r) => {
			const n = measureOf(i, r, m);
			if (Number.isNaN(n)) return [];
			return [
				{
					label: groupLabel(i, r),
					key: groupFilterKey(i, r),
					value: n,
					display: measureText(i, m, n, r.cells)
				}
			];
		}),
		title: counted(
			i,
			m,
			t('group.chartTitle', {
				measure: m.label,
				group: inSentence(i.labelOf(i.group))
			})
		)
	};
}

/** Folds a measure's shares into a pie's slices; the folded tail reads in the measure's shared fields. */
export function pieOf(
	i: GroupChartInputs,
	m: Measured,
	shares: { slices: Slice[]; title: string }
): { slices: Slice[]; title: string } {
	return {
		slices: foldSlices(shares.slices, (n) => measureText(i, m, n, m.shared)),
		title: shares.title
	};
}

/** Lists columns the bars can stack by, or the lines split by: a handful of values, and the measure is in the rows. */
export function splitsOf(i: GroupChartInputs, measure: Measured): ColumnKey[] {
	const m = measure.column;
	if (
		m !== GROUP_COUNT
		&& !i.rows.some((r) => typeof r.cells[m] === 'number')
		&& !readsOf(i, m).amounts
	)
		return [];
	return splitCandidates(
		i.rows.map((r) => r.cells),
		i.columns.filter((c) => c !== i.group)
	);
}

/** Gives items with column `c`'s numbers in the unit its figures count in, where fields beside them state one. */
function brought(
	i: GroupChartInputs,
	items: Record<string, unknown>[],
	c: ColumnKey
) {
	const reads = readsOf(i, c);
	return reads.units
		? inOneUnit(
				items.map((cells, key) => ({ key, cells })),
				c,
				reads
			).map((r) => r.cells)
		: items;
}

/** Stacks the measure per group, split by a column or not, for bars or lines. */
export function barsOf(
	i: GroupChartInputs,
	m: Measured,
	sp: ColumnKey | undefined,
	drawn: ChartKind | undefined
) {
	const stack: Stack = sp
		? stackBars(
				i.groups.map((r) => ({
					...groupMark(i, r),
					members: brought(i, membersOf(i, r, m), m.column)
				})),
				sp,
				m.column === GROUP_COUNT ? undefined : m.column,
				(raw) =>
					formatValue(sp, raw, undefined, i.format, i.optionsOf(sp)).text,
				amountReader(readsOf(i, m.column)),
				readsIn(i, m).looks?.counts
			)
		: {
				series: [{ key: m.key, label: m.label }],
				bars: i.groups.map((r) => {
					const n = measureOf(i, r, m);
					return { ...groupMark(i, r), values: [n], total: n };
				}),
				other: false,
				notAmounts: false
			};
	// Periods stay in time order; categories rank by what's measured, not by row count.
	const rank = (b: Bar) => (Number.isNaN(b.total) ? -Infinity : b.total);
	if (!i.bucket)
		stack.bars.sort(
			(a, b) => Number(rank(b) > rank(a)) - Number(rank(b) < rank(a))
		);
	const names = { measure: m.label, group: inSentence(i.labelOf(i.group)) };
	return {
		stack,
		// The summed rows' shared fields, e.g. one currency for every total.
		format: (n: number) => measureText(i, m, n, m.shared),
		vertical: drawn === 'column',
		title: counted(
			i,
			m,
			sp
				? t('group.chartTitleSplit', {
						...names,
						split: inSentence(i.labelOf(sp))
					})
				: t('group.chartTitle', names)
		)
	};
}
