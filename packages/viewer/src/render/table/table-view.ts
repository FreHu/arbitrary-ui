// Holds fixed text, choices and class names shared by TableView and its parts.
import { internalKey } from '@arbitrary-ui/core/infer/guards';
import { columnKey, type ColumnKey } from '@arbitrary-ui/core/infer/shape';
import type { Aggregate, LeftOut } from '@arbitrary-ui/core/infer/table';
import type { DateFormat } from '@arbitrary-ui/core/infer/values';
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';

/** The select and index columns stick before those pinned left (see PinOffsets). */
export const PIN_SELECT = columnKey(internalKey('select'));
export const PIN_INDEX = columnKey(internalKey('index'));

/**
 * Describes the columns rows render: those pinned left, a wide table's window of the rest, those pinned right.
 *
 * Each kind of row (heading, group line, data, opened comparison, totals) writes out its own walk over
 * the strip. A shared snippet given the cell snippet would render each cell as a dynamic snippet block,
 * with an effect of its own: measured 7% slower moving the column window and 11% slower turning a page
 * (60 columns, 100 rows).
 */
export interface Strip {
	windowed: boolean;
	lead: ColumnKey[];
	shown: ColumnKey[];
	/** Holds the index of `shown`'s first column among all columns. */
	start: number;
	trail: ColumnKey[];
	/** Holds the index of `trail`'s first column among all columns. */
	trailStart: number;
	/** Holds the widths spacers stand in for, before and after the window; 0 for none. */
	before: number;
	after: number;
}

// The classes are in controls.css.
/** Styles the table's toolbar and pager buttons; paper has nothing to press. */
/**
 * Indents a tree's line at `depth`, `extra` rem further (a leaf's name, past its group's toggle): a
 * step per level, `--tree-step` where it is set (on a phone's width, and the web app's Files), else
 * 1.25rem.
 */
export const treeIndent = (depth: number, extra = 0) =>
	`calc(${0.75 + extra}rem + ${depth} * var(--tree-step, 1.25rem))`;

export const BUTTON = 'tool-button';

/** Styles a button led by an icon, as tall as the others. */
export const ICON_BUTTON = `${BUTTON} tool-icon-button`;

/** Styles a select among the buttons, drawn like them. */
export const SELECT = `${BUTTON} tool-select`;

export const PAGE_SIZES = [10, 25, 50, 100];

/** Names the ways a table's items can show (TableModes): a table, cards of fields, tiles of pictures, or code. */
export type TableMode = 'table' | 'cards' | 'tiles' | 'code';

/** Sets the length below which a cell's text rarely wraps past two lines, so it isn't cut short to open. */
export const LONG_TEXT = 80;

/** Describes a column's footer total, formatted; `mixed` when its rows add up unlike currencies. */
export interface Total {
	fn: Aggregate;
	text: string;
	/** Marks a total written once per currency, or per unit: its rows' amounts are in several, which don't add up. */
	per?: 'currency' | 'unit';
	/** Describes a sum's or average's filled cells it left out: they aren't amounts ("n/a", "TBD"). */
	leftOut?: LeftOut;
	/** Says a percentile has too few values to mean more than the extreme one: how many it needs, how many there are. */
	needs?: { needed: number; count: number };
	/** Holds, in a diff, how the total moved from the rows before. */
	delta?: Delta;
}

/** Says how many of a column's filled cells a figure counts, where it leaves some out: "2 of 3 counted". */
export const countedOf = (
	out: Pick<LeftOut, 'count' | 'of'>,
	count: (n: number) => string
) =>
	t('table.countedOf', {
		counted: count(out.of - out.count),
		total: count(out.of)
	});

/** Says why a total is written once per currency, or per unit. */
export const mixedTitle = (per: 'currency' | 'unit') =>
	per === 'unit' ? t('table.mixedUnitsTotal') : t('table.mixedCurrenciesTotal');

/** Adds what a chart leaves out of the column it draws to its caption. */
export const captionCounted = (
	title: string,
	out: Pick<LeftOut, 'count' | 'of'> | undefined,
	count: (n: number) => string
) => (out ? `${title} · ${countedOf(out, count)}` : title);

/**
 * Says why a footer total isn't the plain sum of what shows above it: one per currency, cells left
 * out; or why a percentile shows none. `figure` names the total as its column does.
 */
export function totalTitle(
	total: Total,
	figure: string,
	count: (n: number) => string
): string | undefined {
	if (total.needs)
		return t('table.totalNeedsValues', {
			figure,
			needed: count(total.needs.needed),
			n: count(total.needs.count),
			count: total.needs.count
		});
	if (total.per) return mixedTitle(total.per);
	const out = total.leftOut;
	if (out) {
		const quoted = out.values.map((value) => t('common.quoted', { value }));
		return t('table.totalLeftOutValues', {
			values: listOf(quoted, out.more ? 'unit' : 'conjunction'),
			count: out.count,
			n: count(out.count),
			more: out.more,
			others: count(out.more)
		});
	}
	return undefined;
}

/** Describes a signed change, formatted as its column formats values. */
export interface Delta {
	text: string;
	up: boolean;
}

/** Names the keys that move a page or to an end; the pager's buttons do the same while selecting. */
export type JumpKey = 'Home' | 'PageUp' | 'PageDown' | 'End';

export const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

/** Lists the date styles offered in a date column's menu. */
export const DATE_STYLES: [DateFormat, PlainKey][] = [
	['auto', 'menu.dateAuto'],
	['relative', 'menu.dateRelative'],
	['date', 'menu.dateDate'],
	['datetime', 'menu.dateDateTime'],
	['time', 'menu.dateTime'],
	['month', 'menu.dateMonth'],
	['iso', 'menu.dateIso']
];

const AGG_LABELS: Record<Aggregate, PlainKey> = {
	count: 'aggregate.count',
	distinct: 'aggregate.distinct',
	sum: 'aggregate.sum',
	avg: 'aggregate.average',
	min: 'aggregate.min',
	max: 'aggregate.max',
	median: 'aggregate.median',
	stdev: 'aggregate.stdev',
	range: 'aggregate.range',
	p90: 'aggregate.p90',
	p95: 'aggregate.p95',
	p99: 'aggregate.p99'
};
/** Labels min and max of dates as earliest and latest. */
const DATE_AGG_LABELS: Partial<Record<Aggregate, PlainKey>> = {
	min: 'aggregate.earliest',
	max: 'aggregate.latest'
};

export const aggregateLabel = (fn: Aggregate, dates: boolean) =>
	t((dates && DATE_AGG_LABELS[fn]) || AGG_LABELS[fn]);

export function toggleIn<T>(set: Set<T>, item: T) {
	if (set.has(item)) set.delete(item);
	else set.add(item);
}

/** Picks the layout: numbers line up right on one line; short text stays on one line; long text wraps. */
export function cellLayout(numericColumn: boolean, v: unknown): string {
	if (numericColumn) return 'au-td-num';
	if (typeof v !== 'string') return '';
	if (v.length <= 32) return 'au-td-line';
	// No cap: the table gives long text the width the other columns leave, and wraps it only
	// past that. Long text without spaces (paths, $refs, URLs) must still wrap, not spill over.
	return 'au-td-long';
}
