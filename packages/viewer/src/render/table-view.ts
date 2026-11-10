// Fixed text, choices and class names shared by TableView and its parts.
import { internalKey } from '@arbitrary-ui/core/infer/guards';
import { columnKey, type ColumnKey } from '@arbitrary-ui/core/infer/shape';
import type { Aggregate } from '@arbitrary-ui/core/infer/table';
import type { DateFormat } from '@arbitrary-ui/core/infer/values';
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';

/** The select and index columns stick before those pinned left (see PinOffsets). */
export const PIN_SELECT = columnKey(internalKey('select'));
export const PIN_INDEX = columnKey(internalKey('index'));

/** The columns rows render: those pinned left, a wide table's window of the rest, those pinned right. */
export interface Strip {
	windowed: boolean;
	lead: ColumnKey[];
	shown: ColumnKey[];
	/** Index of `shown`'s first column among all columns. */
	start: number;
	trail: ColumnKey[];
	/** Index of `trail`'s first column among all columns. */
	trailStart: number;
	/** Widths spacers stand in for, before and after the window; 0 for none. */
	before: number;
	after: number;
}

/** The table's toolbar and pager buttons; paper has nothing to press. */
export const BUTTON =
	'rounded-md border border-line px-2 py-1 text-xs text-ink-soft hover:bg-tint disabled:opacity-40 disabled:hover:bg-transparent print:hidden';

/** A button led by an icon: a zero-width strut a text line tall keeps it as tall as the others. */
export const ICON_BUTTON = `${BUTTON} inline-flex items-center px-1.5 before:h-4 before:content-['']`;

/** A select among the buttons, as tall and drawn like them; its list opens in the page's colours. */
export const SELECT = `${BUTTON} bg-transparent *:bg-surface *:text-ink`;

export const PAGE_SIZES = [10, 25, 50, 100];

/** A column's footer total, formatted; `mixed` when its rows add up unlike currencies. */
export interface Total {
	fn: Aggregate;
	text: string;
	mixed?: boolean;
	/** In a diff, how the total moved from the rows before. */
	delta?: Delta;
}

/** A signed change, formatted as its column formats values. */
export interface Delta {
	text: string;
	up: boolean;
}

/** Keys that move a page or to an end; the pager's buttons do the same while selecting. */
export type JumpKey = 'Home' | 'PageUp' | 'PageDown' | 'End';

export const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

/** Date styles offered in a date column's menu. */
export const DATE_STYLES: [DateFormat, PlainKey][] = [
	['auto', 'menu.dateAuto'],
	['relative', 'menu.dateRelative'],
	['date', 'menu.dateDate'],
	['datetime', 'menu.dateDateTime'],
	['time', 'menu.dateTime'],
	['iso', 'menu.dateIso']
];

const AGG_LABELS: Record<Aggregate, PlainKey> = {
	count: 'aggregate.count',
	distinct: 'aggregate.distinct',
	sum: 'aggregate.sum',
	avg: 'aggregate.average',
	min: 'aggregate.min',
	max: 'aggregate.max'
};
/** Min and max of dates read as earliest and latest. */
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

/** Numbers line up right on one line; short text stays on one line; long text wraps. */
export function cellLayout(numericColumn: boolean, v: unknown): string {
	if (numericColumn) return 'au-td-num';
	if (typeof v !== 'string') return '';
	if (v.length <= 32) return 'au-td-line';
	// No cap: the table gives long text the width the other columns leave, and wraps it only
	// past that. Long text without spaces (paths, $refs, URLs) must still wrap, not spill over.
	return 'au-td-long';
}
