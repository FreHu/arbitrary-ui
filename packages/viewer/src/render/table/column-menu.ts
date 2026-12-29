/*
 * Decides what a table's menus offer: a column's right-click menu, its filter's footer, its settings
 * panel, the toolbar's … menu, a tree's group line. Each takes what the table knows of the column
 * and the callbacks that change it, and puts the sections of table-menu.ts together; nothing here
 * reads the table itself.
 */
import IconLanguages from '~icons/lucide/languages';
import IconSquareFunction from '~icons/lucide/square-function';
import IconBraces from '~icons/lucide/braces';
import IconCalendarClock from '~icons/lucide/calendar-clock';
import IconChartColumn from '~icons/lucide/chart-column';
import IconChartNoAxes from '~icons/lucide/chart-no-axes-column';
import IconChartPie from '~icons/lucide/chart-pie';
import IconChartScatter from '~icons/lucide/chart-scatter';
import IconChevronsDownUp from '~icons/lucide/chevrons-down-up';
import IconChevronsUpDown from '~icons/lucide/chevrons-up-down';
import IconListChecks from '~icons/lucide/list-checks';
import IconMaximize from '~icons/lucide/maximize';
import IconMinimize from '~icons/lucide/minimize';
import IconSigma from '~icons/lucide/sigma';
import IconRows from '~icons/lucide/rows-3';
import IconFocus from '~icons/lucide/scan-search';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type {
	ColorScale,
	FieldOptions,
	NamedTone
} from '@arbitrary-ui/core/infer/aui';
import type { Conversion } from '@arbitrary-ui/core/infer/values/convert';
import type { Extent } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { sampleSize } from '@arbitrary-ui/core/infer/sample.svelte';
import {
	isPrimitive,
	KEY_COLUMN,
	VALUE_COLUMN,
	type ColumnKey
} from '@arbitrary-ui/core/infer/shape';
import type { Aggregate, SortDir } from '@arbitrary-ui/core/infer/table';
import type { DateFormat } from '@arbitrary-ui/core/infer/values';
import type { FieldKind } from '../field-kinds';
import type { CellFilterLine } from './filters.svelte';
import type { MenuItem } from '../menu';
import type { ChartChoice } from './table-charts.svelte';
import {
	newColumnItems,
	colorItem,
	columnHeaderActions,
	columnItem,
	convertItems,
	copyItem,
	datesItem,
	filterItem,
	rowsItem,
	sortItem,
	totalItems,
	type Uniqueness
} from './table-menu';
import type { OptionSetter } from './value-settings';

/** Holds what a column's menus go by, read from its rows as the menu opens. */
export interface ColumnFacts {
	kind: FieldKind | undefined;
	/** Tells whether every row's value is filled and none repeated (uniqueAmong's `all`). */
	unique: boolean;
	/** Tells whether its numbers are amounts a chart or a conversion takes: not in a comparison. */
	amounts: boolean;
	date: boolean;
}

/**
 * Tells what a column offers. A unique column has no Group, each group one row, unless it holds
 * dates, which group by a period. A unique identifier's numbers are names, not amounts: no
 * histogram or scatter.
 */
export function columnOffers(f: ColumnFacts, groupable: boolean) {
	const uniqueId = f.unique && f.kind === 'id';
	return {
		group: groupable && (!f.unique || f.date),
		charts: f.amounts && !uniqueId
	};
}

/** Holds the chart lines a column's menu offers (TableChartState's). */
export interface ChartMenus {
	histogramMenu(column: ColumnKey): { shown: boolean; toggle: () => void };
	graphMenu(
		column: ColumnKey
	): { label: string; shown: boolean; toggle: () => void } | undefined;
	scatterMenu(
		column: ColumnKey
	): { shown: boolean; toggle: () => void } | undefined;
	/** Builds the weekday × hour line: unset unless the column holds times of day. */
	weekHoursMenu(
		column: ColumnKey
	): { shown: boolean; toggle: () => void } | undefined;
}

/**
 * Lists the menu's sections about one column: actions, sort, conversion, totals. A unique column
 * has no counting total either: that gives the rows.
 */
export function columnSections(o: {
	column: ColumnKey;
	facts: ColumnFacts;
	groupable: boolean;
	pivot: boolean;
	filtered: boolean;
	/** Marks a menu opened from the column's filter, open already: no Filter. */
	fromFilter: boolean;
	filter: () => void;
	group: () => void;
	expand?: { all: boolean; toggle: () => void };
	charts: ChartMenus;
	/** Shows lists of numbers in this column as inline sparklines; unset when none of the column's rows hold a series. */
	sparkline?: { on: boolean; toggle: () => void };
	/** Splits the table at the column; unset where the host can't. */
	split?: () => void;
	/** Reads the column's cells as lists, split by a separator; unset where they pack none, or aren't text of the file. */
	list?: { separator: string; on: boolean; toggle: () => void };
	/** Tells whether the column holds lists of objects, the only ones a split takes. */
	objectLists: () => boolean;
	/** Removes the column, added from the menu; unset for the data's own. */
	remove?: () => void;
	/** Opens the column's settings beside the table: the Column row's last button. */
	settings?: () => void;
	/** Opens the formula of a computed column; unset for any other. */
	formula?: () => void;
	/** Makes the column's language the one the others are held to; unset but for translations. */
	source?: { on: boolean; toggle: () => void };
	sort: {
		dir: SortDir | undefined;
		/** Names the column the rows are sorted by first, if any. */
		sortedBy: string | undefined;
		/** Tells whether the column is among those sorted by. */
		inSort: boolean;
		set: (dir: SortDir | undefined) => void;
		add: () => void;
	};
	/** Holds the table's rate field and the column's conversion by it; unset where the table has none. */
	rate?: {
		field: ColumnKey;
		label: string;
		currency: () => string | undefined;
		/** Tells whether the column is a conversion's result, which isn't converted again. */
		converted: boolean;
		current: Conversion | undefined;
		set: (c: Conversion | null) => void;
	};
	total: {
		current: Aggregate | null | undefined;
		allowed: Aggregate[];
		label: (fn: Aggregate) => string;
		set: (fn: Aggregate | null) => void;
	};
}): MenuItem[] {
	const { column, facts, charts } = o;
	const offers = columnOffers(facts, o.groupable);
	const columnActions = columnItem({
		filtered: o.filtered,
		filter: o.fromFilter ? undefined : o.filter,
		group: offers.group ? o.group : undefined,
		expand: o.expand,
		histogram: offers.charts ? charts.histogramMenu(column) : undefined,
		graph: o.pivot ? undefined : charts.graphMenu(column),
		scatter: offers.charts ? charts.scatterMenu(column) : undefined,
		weekHours:
			facts.date && !o.pivot ? charts.weekHoursMenu(column) : undefined,
		sparkline: o.sparkline,
		split: o.split && !o.pivot && o.objectLists() ? o.split : undefined,
		list: o.list,
		remove: o.remove,
		settings: o.settings
	});
	const items: MenuItem[] = [
		...(o.formula
			? [
					{
						label: t('formula.editColumn'),
						icon: IconSquareFunction,
						onclick: o.formula
					}
				]
			: []),
		...(columnActions ? [columnActions] : []),
		sortItem({
			dir: o.sort.dir,
			sortedBy: o.sort.sortedBy,
			sort: o.sort.set,
			thenBy:
				o.sort.sortedBy !== undefined && !o.sort.inSort ? o.sort.add : undefined
		})
	];
	const rate = o.rate;
	if (rate && column !== rate.field && !rate.converted && facts.amounts)
		items.push(
			...convertItems({
				to: rate.currency(),
				rateLabel: rate.label,
				current: rate.current,
				viaRate: rate.current?.rate === rate.field,
				rate: rate.field,
				set: rate.set
			})
		);
	items.push(...totalItems({ ...o.total, unique: facts.unique }));
	if (o.source)
		items.push(
			{ separator: true },
			{
				label: t('table.sourceLanguage'),
				icon: IconLanguages,
				checked: o.source.on,
				onclick: o.source.toggle
			}
		);
	return items;
}

/** Says what reading a column found unique: every value, or the first ones read of a bigger table. */
export function uniqueSaid(
	found: 'all' | 'first',
	rowCount: number,
	count: (n: number) => string
): string {
	if (found === 'all')
		return t('filter.allUnique', { n: count(rowCount), count: rowCount });
	return t('filter.firstUnique', {
		n: count(sampleSize()),
		count: sampleSize()
	});
}

/**
 * Lists a column's right-click menu: its heading, then the right-clicked value's filter, the
 * comparison's lines, the column's sections (its settings among them) and notes; copying after; columns to
 * add from it last, as the list can run long. A small table has no toolbar, so showing it as code,
 * selecting, maximizing and the column list come here instead.
 */
export function columnMenuItems(o: {
	/** Holds the right-clicked column; unset off a heading-less part of the table. */
	heading?: {
		label: string;
		/** Says what the column means, where the options or a schema do. */
		description?: string;
		kind: FieldKind | undefined;
		found: Uniqueness;
		rowCount: number;
		count: (n: number) => string;
		header: Parameters<typeof columnHeaderActions>[0];
		filter: CellFilterLine | undefined;
		compare: MenuItem[];
		/** Holds the column's sections (columnSections), its settings among the Column row's buttons. */
		sections: MenuItem[];
		notes: MenuItem[];
		addable: Parameters<typeof newColumnItems>[0];
		/** Holds the formulas to start a new column from, and what opens one; unset where none can be added. */
		formulas?: Parameters<typeof newColumnItems>[1];
	};
	/** Holds the right-clicked cell's value; undefined on a heading. */
	cell: unknown;
	copy: {
		/** Gives what a copy of the cell's value holds, where that isn't the value as written. */
		value?: string;
		text: (text: string) => void;
		/** Copies the column's values; unset without a column. */
		column?: (separator: string) => void;
		items: { copyAs: () => void; download?: () => void };
	};
	code?: () => void;
	/** Reads a CSV's first line as data or as the header; unset for any other table. */
	header?: { asData: boolean; toggle: () => void };
	toolbar: boolean;
	/** Adds a column with a formula; unset where the table has no items of the data. Here only without a toolbar, which has its own button. */
	formula?: () => void;
	rows: Parameters<typeof rowsItem>[0];
	columns: () => MenuItem[];
	/** Shows only the right-clicked cell's object or list (the select option); unset for a value, or where it can't. */
	showOnly?: () => void;
}): MenuItem[] {
	const items: MenuItem[] = [];
	const h = o.heading;
	if (h) {
		const filterHere = h.filter && filterItem(h.filter);
		const uniqueNote = h.found && uniqueSaid(h.found, h.rowCount, h.count);
		items.push(
			// Named once at the top, so the actions below don't each repeat it.
			{
				title: h.label,
				description: h.description,
				kind: h.kind,
				subtitle:
					h.kind
					&& [
						t('value.fieldKind', {
							kind: h.kind as Exclude<FieldKind, 'other'>
						}),
						...(uniqueNote ? [uniqueNote] : [])
					].join(' · '),
				actions: columnHeaderActions(h.header)
			},
			// First under the title: the one click a right-clicked value is most often for.
			...(filterHere ? [filterHere] : []),
			...h.compare,
			...h.sections,
			...h.notes
		);
	}
	const { cell } = o;
	const cellText = isPrimitive(cell) ? String(cell ?? '') : stringify(cell, 2);
	items.push(
		{ separator: true },
		copyItem({
			value: cell === undefined ? undefined : (o.copy.value ?? cellText),
			copy: o.copy.text,
			column: o.copy.column,
			items: o.copy.items
		})
	);
	if (o.showOnly)
		items.push({
			label: t('select.showOnly'),
			icon: IconFocus,
			onclick: o.showOnly
		});
	if (!o.toolbar)
		items.push(
			...(o.code ? [{ label: t('menu.showAsCode'), onclick: o.code }] : []),
			...headerItem(o.header),
			rowsItem(o.rows),
			...(o.formula ? [formulaItem(o.formula)] : []),
			{ separator: true },
			...o.columns()
		);
	if (h) items.push(...newColumnItems(h.addable, h.formulas));
	return items;
}

const CHART_ICONS = {
	scatter: IconChartScatter,
	histogram: IconChartColumn,
	weekHours: IconCalendarClock,
	group: IconChartPie
};

/**
 * Lists the chart picker's lines: each chart named by its heading, checked while it shows; picking
 * one opens it, or closes it. The same list serves the … menu's Chart and a column's filter's.
 */
export function chartItems(choices: ChartChoice[]): MenuItem[] {
	return choices.map((c) => ({
		label: c.label,
		icon: CHART_ICONS[c.kind],
		checked: c.shown,
		onclick: c.toggle
	}));
}

/**
 * Builds a column's filter footer: Group and Total as toggles where the column's menu would offer
 * them, Chart opening the chart picker for this column where it offers any chart, and More, its
 * whole menu.
 */
export function filterFooter(o: {
	facts: ColumnFacts;
	groupable: boolean;
	group: () => void;
	/** Lists the charts about this column (TableChartState.choices). */
	charts: () => ChartChoice[];
	/** Opens the chart picker for this column, at the place given. */
	chart: (x: number, y: number) => void;
	total: {
		current: Aggregate | null | undefined;
		allowed: Aggregate[];
		set: (fn: Aggregate | null) => void;
	};
	more: (x: number, y: number) => void;
}) {
	const offers = columnOffers(o.facts, o.groupable);
	// An identifier's numbers are names: no chart of them, as in the column's menu.
	const choices = offers.charts || o.facts.date ? o.charts() : [];
	const current = o.total.current;
	const options = o.total.allowed.filter(
		(a) => !(o.facts.unique && (a === 'count' || a === 'distinct'))
	);
	const fallback = options.includes('sum') ? 'sum' : options[0];
	return {
		ongroup: offers.group ? o.group : undefined,
		ontotal:
			current || fallback
				? {
						on: !!current,
						toggle: () => o.total.set(current ? null : fallback)
					}
				: undefined,
		onchart: choices.length ? o.chart : undefined,
		onmore: o.more
	};
}

/**
 * Lists the … button's menu: what the toolbar has no room for. Grouping by a column and the chart
 * picker, each opening in place; picking items, summing up the columns, showing the table as code,
 * filling the window with it. A small table's toolbar has only the way to code.
 */
export function moreItems(
	which: 'all' | 'code',
	o: {
		/** Lists the columns the table can be grouped by; empty where it can't be. */
		groupBy?: {
			columns: { key: ColumnKey; label: string }[];
			group: (c: ColumnKey) => void;
		};
		code?: () => void;
		/** Reads a CSV's first line as data or as the header; unset for any other table. */
		header?: { asData: boolean; toggle: () => void };
		selecting: boolean;
		setSelecting: (on: boolean) => void;
		/** Tells whether the table is made from the data: a summary's or a grouped view's has nothing more to sum up. */
		summarizable: boolean;
		summarizing: boolean;
		toggleSummarizing: () => void;
		/** Turns the charts under the headings on or off; unset where that would change nothing. */
		distributions?: { on: boolean; toggle: () => void };
		maximized: boolean;
		setMaximized: (on: boolean) => void;
	}
): MenuItem[] {
	// Each item has the check slot, Select items' alone ever marked: their icons line up.
	const code: MenuItem[] = o.code
		? [
				{
					label: t('menu.showAsCode'),
					icon: IconBraces,
					checked: false,
					onclick: o.code
				}
			]
		: [];
	if (which === 'code') return code;
	const groupBy = o.groupBy?.columns ?? [];
	const tools: MenuItem[] = [
		...(groupBy.length
			? [
					{
						group: t('menu.groupBy'),
						key: 'more.groupBy',
						items: groupBy.map((c): MenuItem => ({
							label: c.label,
							onclick: () => o.groupBy!.group(c.key)
						}))
					}
				]
			: [])
	];
	return [
		...tools,
		...(tools.length ? [{ separator: true } as const] : []),
		{
			label: t('table.selectItems'),
			icon: IconListChecks,
			checked: o.selecting,
			onclick: () => o.setSelecting(!o.selecting)
		},
		...(o.summarizable
			? [
					{
						label: t('table.summarizeColumns'),
						icon: IconSigma,
						checked: o.summarizing,
						onclick: o.toggleSummarizing
					}
				]
			: []),
		...(o.distributions
			? [
					{
						label: t('table.headingCharts'),
						icon: IconChartNoAxes,
						checked: o.distributions.on,
						onclick: o.distributions.toggle
					}
				]
			: []),
		...headerItem(o.header),
		...code,
		{
			label: o.maximized ? t('table.restoreSize') : t('common.maximize'),
			icon: o.maximized ? IconMinimize : IconMaximize,
			checked: false,
			shortcut: 'Shift+F11',
			onclick: () => o.setMaximized(!o.maximized)
		}
	];
}

/** Builds the line that reads a CSV's first line as data, ticked while it is; none for any other table. */
const headerItem = (
	header: { asData: boolean; toggle: () => void } | undefined
): MenuItem[] =>
	header
		? [
				{
					label: t('table.firstLineIsData'),
					icon: IconRows,
					checked: header.asData,
					onclick: header.toggle
				}
			]
		: [];

/** Builds the item that adds a column with a formula. */
const formulaItem = (open: () => void): MenuItem => ({
	label: t('formula.addColumn'),
	icon: IconSquareFunction,
	checked: false,
	onclick: open
});

/** Lists a group line's menu: the host's commands on it, then opening or closing all below it. */
export function groupItems(
	own: MenuItem[],
	setOpenBelow: (open: boolean) => void
): MenuItem[] {
	return [
		...own,
		...(own.length ? [{ separator: true } as const] : []),
		{
			label: t('common.expandAll'),
			icon: IconChevronsUpDown,
			onclick: () => setOpenBelow(true)
		},
		{
			label: t('common.collapseAll'),
			icon: IconChevronsDownUp,
			onclick: () => setOpenBelow(false)
		}
	];
}

/**
 * Lists a right-clicked row's Note line: a button for the value, one for the item, marked where a
 * note is there to edit. A table without a key field says why it takes none.
 */
export function noteItems(
	o:
		| { keyed: false }
		| {
				keyed: true;
				/** Tells whether the cell is a value's, not the key field's, which stands for the item. */
				onValue: boolean;
				valueNote: string | undefined;
				itemNote: string | undefined;
				openValue: () => void;
				openItem: () => void;
		  }
): MenuItem[] {
	if (!o.keyed)
		return [
			{
				label: t('notes.note'),
				options: [
					{ label: t('notes.onThisItem'), onclick: () => {}, disabled: true }
				],
				note: t('notes.noKey')
			}
		];
	return [
		{
			label: t('notes.note'),
			options: [
				...(o.onValue
					? [
							{
								label: t('notes.onThisValue'),
								title: o.valueNote ? t('notes.editValue') : t('notes.addValue'),
								checked: !!o.valueNote,
								onclick: o.openValue
							}
						]
					: []),
				{
					label: t('notes.onThisItem'),
					title: o.itemNote ? t('notes.editItem') : t('notes.addItem'),
					checked: !!o.itemNote,
					onclick: o.openItem
				}
			]
		}
	];
}

/**
 * Tells whether a column has options of its own to set from its menu: a column of the data's own, not one added from inside a field, calculated or converted, which has no field of its own.
 */
export function ownsFieldOptions(
	column: ColumnKey,
	o: {
		pivot: boolean;
		groupable: boolean;
		added: boolean;
		converted: boolean;
		calculated: boolean;
	}
): boolean {
	return (
		!o.pivot
		&& o.groupable
		&& column !== KEY_COLUMN
		&& column !== VALUE_COLUMN
		&& !o.added
		&& !o.converted
		&& !o.calculated
	);
}

/** Lists how the column's values look in the table: a number column's colors, a date column's style. */
export function lookItems(o: {
	range: Extent | undefined;
	measure: boolean;
	scale: ColorScale | undefined;
	setScale: (scale: ColorScale | null) => void;
	span?: Parameters<typeof colorItem>[3];
	date: boolean;
	dateFormat: DateFormat;
	setDateFormat: (style: DateFormat) => void;
	sparkline?: { on: boolean; toggle: () => void };
}): MenuItem[] {
	const items: MenuItem[] = [];
	if (o.range && o.measure)
		items.push(colorItem(o.range, o.scale, o.setScale, o.span));
	if (o.date) items.push(datesItem(o.dateFormat, o.setDateFormat));
	if (o.sparkline)
		items.push({
			label: t('menu.showAsSparkline'),
			checked: o.sparkline.on,
			onclick: o.sparkline.toggle
		});
	return items;
}

/**
 * Builds a column's settings panel: its name and description where its options can be set, then
 * how its values read, then its part in the table. A section with nothing in it goes.
 */
export function columnPanel(o: {
	column: ColumnKey;
	label: string;
	kind: FieldKind | undefined;
	/** Sets the column's options; unset where ownsFieldOptions says no. */
	set: OptionSetter | undefined;
	description: string | undefined;
	shows: MenuItem[];
	/** Holds whether the column names the table's items (the `title` option), and how to change it. */
	namesItems: { on: boolean; toggle: () => void };
	/**
	 * Holds whether the column's label shows beside its value (the `labelHidden` option hides it);
	 * unset where it has no label beside its value, as a column under its header.
	 */
	labelShown?: boolean;
}) {
	const { set } = o;
	const shown = o.labelShown;
	return {
		column: o.column,
		title: o.label,
		kind: o.kind,
		label: set && {
			value: o.label,
			set: (text: string) => set('label', text || undefined)
		},
		description: set && {
			value: o.description ?? '',
			set: (text: string) => set('description', text.trim() || undefined)
		},
		sections: [
			{ heading: t('columnSettings.shows'), items: o.shows },
			{
				heading: t('columnSettings.inTable'),
				items: set
					? [
							{
								label: t('menu.namesItems'),
								checked: o.namesItems.on,
								onclick: o.namesItems.toggle
							},
							...(shown === undefined
								? []
								: [
										{
											label: t('menu.showLabel'),
											checked: shown,
											onclick: () => set('labelHidden', shown || undefined)
										}
									])
						]
					: []
			}
		].filter((section) => section.items.length)
	};
}

/** Renames a column's values and colors its chips, by each value's key as written. */
export interface ValueNaming {
	/** Tells whether the values show as chips or yes/no marks, the only ones a color applies to. */
	tones: boolean;
	toneOf: (key: string) => NamedTone | undefined;
	/** Names the value; undefined gives it back its own text. */
	rename: (key: string, name: string | undefined) => void;
	setTone: (key: string, tone: NamedTone | undefined) => void;
}

/** Gives `map` with `key` set to `value`, or without it; no map once it's empty. */
function withKey<V>(
	map: Record<string, V> | undefined,
	key: string,
	value: V | undefined
): Record<string, V> | undefined {
	const next = { ...map };
	if (value === undefined) delete next[key];
	else next[key] = value;
	return Object.keys(next).length ? next : undefined;
}

/** Makes a column's value naming, through the `values` and `tones` options. */
export function valueNaming(
	kind: FieldKind | undefined,
	own: FieldOptions | undefined,
	set: OptionSetter
): ValueNaming {
	return {
		tones: kind === 'chip' || kind === 'boolean' || own?.format === 'chip',
		toneOf: (key) => own?.tones?.[key],
		rename: (key, name) => set('values', withKey(own?.values, key, name)),
		setTone: (key, tone) => set('tones', withKey(own?.tones, key, tone))
	};
}
