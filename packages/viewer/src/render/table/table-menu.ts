/*
 * Builds the table's right-click menu, a section at a time. Each builder takes only what its section
 * shows and does, so table-menus.svelte.ts strings them together and the sections can be read (and tested)
 * without the table around them.
 */
import { numberFormat } from '@arbitrary-ui/core/i18n/intl';
import {
	MEASURE_UNITS,
	measureKind,
	type MeasureKind
} from '@arbitrary-ui/core/infer/values/measures';
import {
	BITRATE_UNITS,
	DURATION_UNITS,
	PERCENT_SCALES
} from '@arbitrary-ui/core/infer/aui-options';
import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import { oneLine, shorten } from '@arbitrary-ui/core/infer/shorten';
import type { FormulaStart } from './formula-starts';
import IconSquareFunction from '~icons/lucide/square-function';
import IconArrowDownWideNarrow from '~icons/lucide/arrow-down-wide-narrow';
import IconArrowLeftToLine from '~icons/lucide/arrow-left-to-line';
import IconArrowRightToLine from '~icons/lucide/arrow-right-to-line';
import IconArrowUpNarrowWide from '~icons/lucide/arrow-up-narrow-wide';
import IconSplit from '~icons/lucide/between-horizontal-start';
import IconCalculator from '~icons/lucide/calculator';
import IconCalendarClock from '~icons/lucide/calendar-clock';
import IconChartColumn from '~icons/lucide/chart-column';
import IconChartScatter from '~icons/lucide/chart-scatter';
import IconCopy from '~icons/lucide/copy';
import IconCornerDownRight from '~icons/lucide/corner-down-right';
import IconDownload from '~icons/lucide/download';
import IconEyeOff from '~icons/lucide/eye-off';
import IconTags from '~icons/lucide/tags';
import IconFunnel from '~icons/lucide/funnel';
import IconFunnelX from '~icons/lucide/funnel-x';
import IconGroup from '~icons/lucide/group';
import IconListChecks from '~icons/lucide/list-checks';
import IconListOrdered from '~icons/lucide/list-ordered';
import IconMaximize from '~icons/lucide/maximize';
import IconMinimize from '~icons/lucide/minimize';
import IconPanelBottom from '~icons/lucide/panel-bottom';
import IconPanelBottomClosed from '~icons/lucide/panel-bottom-dashed';
import IconUnfold from '~icons/lucide/unfold-vertical';
import IconWaypoints from '~icons/lucide/waypoints';
import IconX from '~icons/lucide/x';
import IconSettings from '~icons/lucide/sliders-horizontal';
import type { Extent } from '@arbitrary-ui/core/infer/guards';
import type { Conversion } from '@arbitrary-ui/core/infer/values/convert';
import {
	formats,
	isBuiltInFormat,
	MASKS,
	rangeFromText,
	type ColorScale,
	type FormatKind,
	type Ellipsis,
	type FieldOptions,
	type Mask,
	type SourceUnit,
	type TextStyle
} from '@arbitrary-ui/core/infer/aui';
import { valueKinds } from '@arbitrary-ui/core/plugins';
import { maskOne } from '@arbitrary-ui/core/infer/values/mask';
import { valueKey } from '@arbitrary-ui/core/infer/filters';
import { perColumn } from '@arbitrary-ui/core/infer/per-column';
import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
import type { ValueText } from '@arbitrary-ui/core/infer/table';
import {
	STATISTICS,
	type Aggregate,
	type SortDir
} from '@arbitrary-ui/core/infer/table';
import type { DateFormat, UnclearFix } from '@arbitrary-ui/core/infer/values';
import type { MenuItem, MenuOption } from '../menu';
import type { PinSide } from './table-columns';
import { DATE_STYLES } from './table-view';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { sampleSize } from '@arbitrary-ui/core/infer/sample.svelte';

/**
 * Builds the one line of everything copyable: the right-clicked cell's value, the column's values one per
 * line or comma separated, and the matching items in a format picked next, or downloaded as CSV (`download`,
 * unset where the page can't save).
 */
export function copyItem(o: {
	value?: string;
	copy: (text: string) => void;
	column?: (separator: string) => void;
	items: { copyAs: () => void; download?: () => void };
}): MenuItem {
	const options: MenuOption[] = [];
	const { value, column } = o;
	if (value !== undefined)
		options.push({
			label: t('common.value'),
			icon: IconCopy,
			onclick: () => o.copy(value)
		});
	if (column)
		options.push(
			{ label: t('menu.copyOnePerLine'), onclick: () => column('\n') },
			{ label: t('menu.copyCommaSeparated'), onclick: () => column(', ') }
		);
	options.push({
		label: t('menu.copyItemsAs'),
		icon: IconCopy,
		title: t('menu.copyItemsAsTitle'),
		onclick: o.items.copyAs
	});
	if (o.items.download)
		options.push({
			label: t('menu.download'),
			icon: IconDownload,
			title: t('menu.downloadTitle'),
			onclick: o.items.download
		});
	return { label: t('common.copy'), options };
}

/**
 * Builds the column's filter in one line: a right-clicked cell's value as one (only rows with it, or
 * every row but those), and Clear. Returns undefined when there is nothing to offer: a heading on an unfiltered column.
 */
export function filterItem(o: {
	/** Holds the right-clicked value as shown in its cell, and how to filter to it or away from it. */
	cell?: { value: string; only: () => void; without: () => void };
	/** Describes this column's filter in words, if it has one, named in Clear's tooltip. */
	filtered: string | undefined;
	clear: () => void;
}): MenuItem | undefined {
	if (!o.cell && o.filtered === undefined) return undefined;
	const options: MenuOption[] = [];
	if (o.cell) {
		const v = o.cell.value;
		const value = shorten(v, 80);
		options.push(
			{
				label: t('menu.filterOnly'),
				icon: IconFunnel,
				title: t('menu.filterOnlyTitle', { value }),
				onclick: o.cell.only
			},
			{
				label: t('menu.filterWithout'),
				icon: IconFunnelX,
				title: t('menu.filterWithoutTitle', { value }),
				onclick: o.cell.without
			}
		);
	}
	options.push({
		label: t('common.clear'),
		icon: IconX,
		title: o.filtered && t('table.filteredBy', { filter: o.filtered }),
		disabled: o.filtered === undefined,
		onclick: o.clear
	});
	return { label: t('menu.filter'), options };
}

/** Builds the selection mode and maximizing items, for a small table, which has no toolbar to hold them. */
export function rowsItem(o: {
	selecting: boolean;
	onselecting: () => void;
	maximized: boolean;
	onmaximized: () => void;
}): MenuItem {
	return {
		label: t('common.items'),
		options: [
			{
				label: o.selecting ? t('menu.stopSelecting') : t('menu.select'),
				icon: IconListChecks,
				title: t('menu.selectTitle'),
				checked: o.selecting,
				onclick: o.onselecting
			},
			{
				label: o.maximized ? t('table.restoreSize') : t('common.maximize'),
				icon: o.maximized ? IconMinimize : IconMaximize,
				title: t('common.maximizeTitle'),
				checked: o.maximized,
				onclick: o.onmaximized
			}
		]
	};
}

export function sortItem(o: {
	/** Holds this column's sort direction, if it is the sorted one. */
	dir: SortDir | undefined;
	/** Names the column the table is sorted by, in Clear's tooltip. */
	sortedBy: string | undefined;
	sort: (dir: SortDir | undefined) => void;
	/** Adds the column to the sort, to order the rows it leaves tied; while another column leads it. */
	thenBy?: () => void;
}): MenuItem {
	return {
		label: t('menu.sort'),
		options: [
			...(o.thenBy && o.sortedBy
				? [
						{
							label: t('menu.sortThenBy'),
							icon: IconListOrdered,
							title: t('menu.sortThenByTitle'),
							onclick: o.thenBy
						}
					]
				: []),
			{
				label: t('menu.sortAscending'),
				title: t('menu.sortAscendingTitle'),
				icon: IconArrowUpNarrowWide,
				checked: o.dir === 'asc',
				onclick: () => o.sort('asc')
			},
			{
				label: t('menu.sortDescending'),
				title: t('menu.sortDescendingTitle'),
				icon: IconArrowDownWideNarrow,
				checked: o.dir === 'desc',
				onclick: () => o.sort('desc')
			},
			{
				label: t('common.clear'),
				icon: IconX,
				iconOnly: true,
				title: o.sortedBy
					? t('menu.sortClearTitle', { column: o.sortedBy })
					: undefined,
				disabled: o.sortedBy === undefined,
				onclick: () => o.sort(undefined)
			}
		]
	};
}

/** Says how a column's line below each row starts: in full, or closed under its heading. */
export type DetailLine = 'open' | 'closed';

/**
 * Adds icons that pin to either edge, show below the row and hide, beside the column's name at the
 * top of its menu.
 */
export function columnHeaderActions(o: {
	canHide: boolean;
	hide: () => void;
	pinned: PinSide | undefined;
	pin: (side: PinSide | false) => void;
	/** Says how the column shows below its row, unset where it is a column. */
	detail: DetailLine | undefined;
	/** Shows it below the row so; undefined makes it a column again. */
	setDetail: (line: DetailLine | undefined) => void;
}): MenuOption[] {
	return [
		{
			label: o.pinned === 'start' ? t('menu.unpin') : t('menu.pinStart'),
			icon: IconArrowLeftToLine,
			title: o.pinned === 'start' ? undefined : t('menu.pinStartTitle'),
			checked: o.pinned === 'start',
			onclick: () => o.pin(o.pinned === 'start' ? false : 'start')
		},
		{
			label: o.pinned === 'end' ? t('menu.unpin') : t('menu.pinEnd'),
			icon: IconArrowRightToLine,
			title: o.pinned === 'end' ? undefined : t('menu.pinEndTitle'),
			checked: o.pinned === 'end',
			onclick: () => o.pin(o.pinned === 'end' ? false : 'end')
		},
		{
			label: t('menu.detail'),
			icon: IconPanelBottom,
			title:
				o.detail === 'open' ? t('menu.detailOffTitle') : t('menu.detailTitle'),
			checked: o.detail === 'open',
			onclick: () => o.setDetail(o.detail === 'open' ? undefined : 'open')
		},
		{
			label: t('menu.detailClosed'),
			icon: IconPanelBottomClosed,
			title:
				o.detail === 'closed'
					? t('menu.detailOffTitle')
					: t('menu.detailClosedTitle'),
			checked: o.detail === 'closed',
			onclick: () => o.setDetail(o.detail === 'closed' ? undefined : 'closed')
		},
		{
			label: t('menu.hide'),
			icon: IconEyeOff,
			title: t('menu.hideTitle'),
			disabled: !o.canHide,
			onclick: o.hide
		}
	];
}

/** Builds Filter, and the items that apply where they do: group, expand, histogram, scatter, weekday × hour, graph, remove an added column; nothing when none applies. */
export function columnItem(o: {
	filtered: boolean;
	/** Opens the column's filter; left out where the filter is open already. */
	filter?: () => void;
	group?: () => void;
	/** For a column of objects or lists: opens it on every row at once, or closes them all. */
	expand?: { all: boolean; toggle: () => void };
	histogram?: { shown: boolean; toggle: () => void };
	/** Shows rows as links between this column's values and a column sharing them, e.g. "Graph: Origin → Destination". */
	graph?: { label: string; shown: boolean; toggle: () => void };
	/** Plots this number column against another, as dots. */
	scatter?: { shown: boolean; toggle: () => void };
	/** Shows when in the week this date column's moments fall, as a weekday × hour heatmap. */
	weekHours?: { shown: boolean; toggle: () => void };
	/** Shows lists of numbers in this column as inline sparklines. */
	sparkline?: { on: boolean; toggle: () => void };
	/** For a column of lists of objects: makes a row of each object, beside what it sat in. */
	split?: () => void;
	/** For a column whose cells pack a list into text: reads each as a list, split by `separator`. */
	list?: { separator: string; on: boolean; toggle: () => void };
	remove?: () => void;
	/** Opens the column's settings in the side panel: the row's last button. */
	settings?: () => void;
}): MenuItem | undefined {
	const actions: MenuOption[] = o.filter
		? [
				{
					label: t('menu.filter'),
					icon: IconFunnel,
					checked: o.filtered,
					onclick: o.filter
				}
			]
		: [];
	if (o.group)
		actions.push({
			label: t('menu.group'),
			icon: IconGroup,
			title: t('menu.groupTitle'),
			onclick: o.group
		});
	if (o.expand)
		actions.push({
			label: o.expand.all ? t('menu.collapse') : t('menu.expand'),
			icon: IconUnfold,
			title: o.expand.all ? t('menu.collapseTitle') : t('menu.expandTitle'),
			checked: o.expand.all,
			onclick: o.expand.toggle
		});
	if (o.histogram)
		actions.push({
			label: t('menu.histogram'),
			icon: IconChartColumn,
			checked: o.histogram.shown,
			onclick: o.histogram.toggle
		});
	if (o.scatter)
		actions.push({
			label: t('menu.scatter'),
			icon: IconChartScatter,
			title: t('menu.scatterTitle'),
			checked: o.scatter.shown,
			onclick: o.scatter.toggle
		});
	if (o.weekHours)
		actions.push({
			label: t('menu.weekHours'),
			icon: IconCalendarClock,
			title: t('menu.weekHoursTitle'),
			checked: o.weekHours.shown,
			onclick: o.weekHours.toggle
		});
	if (o.sparkline)
		actions.push({
			label: t('menu.showAsSparkline'),
			checked: o.sparkline.on,
			onclick: o.sparkline.toggle
		});
	if (o.graph)
		actions.push({
			label: o.graph.label,
			icon: IconWaypoints,
			title: t('menu.graphTitle'),
			checked: o.graph.shown,
			onclick: o.graph.toggle
		});
	if (o.split)
		actions.push({
			label: t('table.splitItems'),
			icon: IconSplit,
			title: t('menu.splitTitle'),
			onclick: o.split
		});
	if (o.list)
		actions.push({
			label: t('menu.splitList', { separator: o.list.separator }),
			icon: IconTags,
			title: t('menu.splitListTitle'),
			checked: o.list.on,
			onclick: o.list.toggle
		});
	// A column added from the menu goes again from here.
	if (o.remove) actions.push({ label: t('menu.remove'), onclick: o.remove });
	if (o.settings)
		actions.push({
			label: t('common.settings'),
			icon: IconSettings,
			title: t('columnSettings.open'),
			onclick: o.settings
		});
	return actions.length
		? { label: t('menu.column'), options: actions }
		: undefined;
}

/** Builds a number column's color scale; `± around 0` only where zero sits inside the values. */
export function colorItem(
	range: Extent,
	scale: ColorScale | undefined,
	set: (scale: ColorScale | null) => void,
	/** Sets the values the colors run between, typed beside the choices while a scale is on. */
	span?: {
		current: [number, number] | undefined;
		text: (n: number) => string;
		set: (span: [number, number] | undefined) => void;
	}
): MenuItem {
	const options: MenuOption[] = [
		{
			label: t('menu.colorOff'),
			checked: !scale,
			onclick: () => set(null)
		},
		{
			label: t('menu.colorShade'),
			title: t('menu.colorShadeTitle'),
			checked: scale === 'shade',
			onclick: () => set('shade')
		},
		{
			label: t('menu.colorBar'),
			title: t('menu.colorBarTitle'),
			checked: scale === 'bar',
			onclick: () => set('bar')
		}
	];
	if (range.min < 0 && range.max > 0)
		options.push({
			label: t('menu.colorDiverge'),
			title: t('menu.colorDivergeTitle'),
			checked: scale === 'diverge',
			onclick: () => set('diverge')
		});
	const shown = (r: readonly [number, number]) =>
		`${span!.text(r[0])} – ${span!.text(r[1])}`;
	return {
		label: t('menu.color'),
		options,
		...(span
			&& scale && {
				input: {
					label: t('menu.colorRange'),
					value: span.current ? shown(span.current) : '',
					placeholder: shown([range.min, range.max]),
					title: t('menu.colorRangeTitle'),
					onchange: (text) => {
						const r = rangeFromText(text);
						if (r !== null) span.set(r);
					}
				}
			})
	};
}

/** Says how a date column's cells show, and sets it. */
export interface DateStyling {
	current: DateFormat;
	set: (style: DateFormat) => void;
}

/** Puts a group's lines under what the file has and what shows; without a line of the first, none needs a heading. */
const bothHalves = (inFile: MenuItem[], shownAs: MenuItem[]): MenuItem[] =>
	inFile.length
		? [
				{ heading: t('columnSettings.inFile') },
				...inFile,
				...(shownAs.length
					? [{ heading: t('columnSettings.shownAs') }, ...shownAs]
					: [])
			]
		: shownAs;

/** Builds the Dates group: the zone the file's times were written in, where it leaves that open, and their style. */
export function datesItem(
	styling: DateStyling | undefined,
	zone?: MenuItem
): MenuItem {
	return {
		group: t('menu.dates'),
		key: 'dates',
		...(zone && { asks: t('columnSettings.zoneNotStated') }),
		items: bothHalves(
			zone ? [zone] : [],
			styling
				? [
						{
							label: t('menu.dateStyle'),
							brief: true,
							options: DATE_STYLES.map(([style, label]) => ({
								label: t(label),
								title:
									style === 'relative'
										? t('menu.dateRelativeTitle')
										: undefined,
								checked: styling.current === style,
								onclick: () => styling.set(style)
							}))
						}
					]
				: []
		)
	};
}

/** Cuts a preview to one short line, so a long text or a JSON value doesn't widen the menu. */
function previewLine(text: string): string {
	return shorten(oneLine(text), 40);
}

/** Names a format as the menu offers it: the built-in ones from the catalog, a plugin's by its own label. */
function formatName(format: FormatKind): string {
	if (isBuiltInFormat(format)) return t('menu.formatName', { format });
	return (
		valueKinds()
			.find((k) => k.kind === format)
			?.label?.() ?? format
	);
}

/**
 * Builds the Format group: Auto, then the formats that can show the right-clicked value, each showing it
 * so, the current one ticked. One that can't show it isn't listed, unless it is the current one, so it
 * can be taken off. No `preview`, every format and no previews.
 */
export function formatItem(o: {
	current: FormatKind | undefined;
	/** Gives the value formatted so, undefined where the format can't show it; unset, there is no value to show. */
	preview: ((format: FormatKind | undefined) => string | undefined) | undefined;
	set: (format: FormatKind | undefined) => void;
	/** Names the kind the value is read as without a format, for the Auto line: "Date and time". */
	detected: string | undefined;
	/** Sets the code's language, offered under Code while it is the format. */
	language: {
		current: string | undefined;
		set: (lang: string | undefined) => void;
	};
}): MenuItem {
	const fitting: MenuItem[] = formats().flatMap((format) => {
		const shown = o.preview?.(format);
		const fits = o.preview === undefined || shown !== undefined;
		return fits || o.current === format
			? [
					{
						label: formatName(format),
						checked: o.current === format,
						note: shown && previewLine(shown),
						onclick: () => o.set(format)
					}
				]
			: [];
	});
	// Under Code, while it is the format: the languages the viewer colors, by their names.
	if (o.current === 'code') {
		const lang = o.language.current?.toLowerCase();
		const at = fitting.findIndex((i) => 'checked' in i && i.checked);
		fitting.splice(at + 1, 0, {
			label: t('common.language'),
			options: [
				{
					label: t('menu.languageGuess'),
					checked: !lang,
					onclick: () => o.language.set(undefined)
				},
				...CODE_LANGUAGES.map((l) => ({
					label: l.toUpperCase(),
					checked: lang === l,
					onclick: () => o.language.set(l)
				}))
			]
		});
	}
	return {
		group: t('menu.format'),
		key: 'format',
		items: [
			// The default names what the values are read as; the value itself is in the cell already.
			{
				label: o.detected ?? t('menu.formatAuto'),
				checked: o.current === undefined,
				onclick: () => o.set(undefined)
			},
			...fitting
		]
	};
}

/** Lists the languages a code value is colored in, by the extension the `language` option names them by. */
const CODE_LANGUAGES = ['css', 'html', 'xml', 'sql'] as const;

/** Lists the currencies the Number group offers beside the data's own; others are the aui file's. */
const CURRENCIES = ['EUR', 'USD', 'GBP', 'JPY'] as const;

/** Lists what a column's numbers may stand for: the multiplier that shows them as meant. */
const SCALES = [undefined, 0.01, 1000, 1_000_000] as const;

/** Writes a scale as its factor, `×1,000` or `÷100`: in words, hundredths are easily read as hundreds. */
function scaleName(times: number): string {
	const factor = (n: number) => numberFormat(undefined, {}).format(n);
	return times < 1 ? `÷${factor(1 / times)}` : `×${factor(times)}`;
}

/**
 * Builds the Number group of a column of numbers: how the file writes them, the currency of money, and the decimals
 * they show with. Each choice's tooltip shows the right-clicked number so.
 */
export function numberItem(o: {
	own: FieldOptions | undefined;
	money: boolean;
	/** Tells whether the values are numbers: a text with a separator stated has that line alone. */
	numbers: boolean;
	/** Holds the line for the mark before the file's decimals, where they are read from text. */
	separator?: MenuItem;
	/** Says the file leaves that mark open. */
	asks?: boolean;
	/** Tells whether the values state their own currency and scale (money objects): only decimals are a choice. */
	stated?: boolean;
	/** Gives the right-clicked number shown with these options over the column's; unset, no value to show. */
	preview: ((options: FieldOptions) => string) | undefined;
	set: <K extends 'decimals' | 'multiplier' | 'currency'>(
		option: K,
		value: FieldOptions[K] | undefined
	) => void;
}): MenuItem {
	const tip = (options: FieldOptions) => o.preview?.({ ...o.own, ...options });
	const currencies = [
		...new Set([...CURRENCIES, ...(o.own?.currency ? [o.own.currency] : [])])
	];
	const decimals: MenuItem = {
		label: t('menu.decimals'),
		options: [undefined, 0, 1, 2, 3, 4].map((d) => ({
			label: d === undefined ? t('menu.decimalsAuto') : String(d),
			title: tip({ decimals: d }),
			checked: o.own?.decimals === d,
			onclick: () => o.set('decimals', d)
		}))
	};
	const scale: MenuItem = {
		label: t('menu.numberScale'),
		options: SCALES.map((m) => ({
			label: m === undefined ? t('menu.numberScaleAuto') : scaleName(m),
			title: tip({ multiplier: m }),
			checked: o.own?.multiplier === m,
			onclick: () => o.set('multiplier', m)
		}))
	};
	const currency: MenuItem = {
		label: t('menu.currency'),
		options: [
			{
				label: t('menu.currencyFromData'),
				checked: !o.own?.currency,
				onclick: () => o.set('currency', undefined)
			},
			// ISO 4217 codes read the same in every language.
			...currencies.map((c) => ({
				label: c,
				title: tip({ currency: c }),
				checked: o.own?.currency === c,
				onclick: () => o.set('currency', c)
			}))
		]
	};
	return {
		group: t('menu.number'),
		key: 'number',
		...(o.asks && { asks: t('columnSettings.separatorNotStated') }),
		items: bothHalves(
			[
				...(o.separator ? [o.separator] : []),
				...(o.stated || !o.numbers ? [] : [scale]),
				...(!o.stated && o.numbers && (o.money || o.own?.currency)
					? [currency]
					: [])
			],
			o.numbers ? [decimals] : []
		)
	};
}

/**
 * Builds the line that settles what a column's values mean, where the data doesn't say: the zone its
 * times were written in, what its clocks count, or its numbers' unit. Shown while the column's
 * heading marks it unclear, and while an option settles it, so it can be changed back.
 */
export function settleItem(o: {
	fix: UnclearFix;
	current: string | undefined;
	/** Names the reader's own time zone, offered beside UTC. */
	zone: string | undefined;
	set: (value: string | undefined) => void;
}): MenuItem {
	const choice = (
		value: string,
		label = value,
		title?: string
	): MenuOption => ({
		label,
		title,
		checked: o.current === value,
		// A pick, however early in the line: none of them is a default.
		keepOpen: true,
		onclick: () => o.set(o.current === value ? undefined : value)
	});
	if (o.fix.option === 'sourceZone') {
		const zones = [
			...new Set(['UTC', o.zone, o.current].filter((z) => z !== undefined))
		];
		return {
			label: t('menu.writtenInZone'),
			options: zones.map((z) => choice(z)),
			note: t('menu.writtenInZoneNote')
		};
	}
	if (o.fix.option === 'sourceClock')
		return {
			label: t('menu.clock'),
			options: [
				choice('h:mm', 'h:mm', t('menu.clockHours')),
				choice('m:ss', 'm:ss', t('menu.clockMinutes'))
			]
		};
	if (o.fix.option === 'sourceDecimalSeparator')
		return {
			label: t('menu.decimalSeparator'),
			options: [
				choice(',', ',', t('menu.decimalComma')),
				choice('.', '.', t('menu.decimalDot'))
			]
		};
	const words: Partial<Record<SourceUnit, string>> = {
		us: 'µs',
		fraction: t('menu.unitFraction'),
		percent: t('menu.unitPercent')
	};
	const [first] = o.fix.values;
	let kind: 'time' | 'rate' | 'share' = 'time';
	if (isOneOf(PERCENT_SCALES, first) || first === 'bp') kind = 'share';
	else if (isOneOf(BITRATE_UNITS, first)) kind = 'rate';
	return {
		label: t('menu.unitKind', { kind }),
		brief: true,
		// Units keep their symbols (ms, kbps) in every language; scales are said in words.
		options: o.fix.values.map((u) => choice(u, words[u] ?? u))
	};
}

/** Lists the units a column's numbers can be in, by what they measure. */
const UNIT_CHOICES: [
	kind: 'time' | 'rate' | MeasureKind,
	units: SourceUnit[]
][] = [
	['time', [...DURATION_UNITS]],
	...(
		[
			...['weight', 'length', 'area', 'volume'],
			...['speed', 'frequency', 'temperature']
		] as MeasureKind[]
	).map((kind): [MeasureKind, SourceUnit[]] => [
		kind,
		MEASURE_UNITS.filter((u) => measureKind(u) === kind)
	]),
	['rate', [...BITRATE_UNITS]]
];

/** Builds the Unit group: what the file's numbers, or its clocks, count. */
export function unitItem(o: {
	/** Holds the line that settles it, where the file leaves it open: a few choices, in place of all units. */
	settle: MenuItem | undefined;
	/** Holds the only choices that fit, under the default: a percentage's two scales, what a clock counts. */
	only: MenuItem | undefined;
	/** Holds the unit picked, by the reader or the aui file; unset for one the app settled. */
	current: string | undefined;
	/** Names what the numbers count while none is picked: none, or the unit their name states. */
	byDefault: string;
	set: (unit: SourceUnit | undefined) => void;
}): MenuItem {
	const all = (): MenuItem[] => [
		{
			label: o.byDefault,
			checked: o.current === undefined,
			onclick: () => o.set(undefined)
		},
		...(o.only
			? [o.only]
			: UNIT_CHOICES.map(([kind, units]): MenuItem => ({
					label: t('menu.unitKind', {
						kind: kind as Exclude<typeof kind, 'temperature'>
					}),
					brief: true,
					options: units.map((unit) => ({
						label: unit === 'us' ? 'µs' : unit,
						checked: o.current === unit,
						keepOpen: true,
						onclick: () => o.set(unit)
					}))
				})))
	];
	return {
		group: t('menu.unit'),
		key: 'unit',
		...(o.settle && { asks: t('columnSettings.unitNotStated') }),
		items: bothHalves(o.settle ? [o.settle] : all(), [])
	};
}

/** Builds the Text group: bold, italic, underline, a heading level, and where long text is cut. */
export function textItem(o: {
	styles: readonly TextStyle[];
	ellipsis: Ellipsis | undefined;
	set: (styles: TextStyle[] | undefined) => void;
	setEllipsis: (ellipsis: Ellipsis | undefined) => void;
}): MenuItem {
	const level = o.styles.find((s) => /^h\d$/.test(s));
	const others = o.styles.filter((s) => s !== level);
	const write = (styles: TextStyle[]) =>
		o.set(styles.length ? styles : undefined);
	const names = {
		bold: t('menu.textBold'),
		italic: t('menu.textItalic'),
		underline: t('menu.textUnderline')
	};
	const toggle = (s: 'bold' | 'italic' | 'underline'): MenuOption => ({
		label: names[s],
		checked: o.styles.includes(s),
		keepOpen: true,
		onclick: () =>
			write(
				o.styles.includes(s)
					? o.styles.filter((x) => x !== s)
					: [...o.styles, s]
			)
	});
	const cuts = [
		[undefined, 'menu.cutAuto'],
		['middle', 'menu.cutMiddle'],
		['end', 'menu.cutEnd'],
		['none', 'menu.cutNone']
	] as const;
	return {
		group: t('menu.text'),
		key: 'text',
		items: [
			{
				label: t('menu.textStyle'),
				options: [toggle('bold'), toggle('italic'), toggle('underline')]
			},
			{
				label: t('menu.heading'),
				options: [
					{
						label: t('menu.none'),
						checked: !level,
						onclick: () => write(others)
					},
					...(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const).map((h) => ({
						label: h.slice(1),
						checked: level === h,
						onclick: () => write([h, ...others])
					}))
				]
			},
			{
				label: t('menu.cut'),
				options: cuts.map(([e, label]) => ({
					label: t(label),
					checked: o.ellipsis === e,
					onclick: () => o.setEllipsis(e)
				}))
			}
		]
	};
}

/**
 * Builds the Mask group: no mask, then each, the current one ticked. Each shows `sample` (a value as
 * written in the file) masked that way, so the reader picks by what they'll see; no sample, no preview.
 * Under them, that exports keep the mask, and why no mask can't be picked where it is set elsewhere: said here alone, not at each export.
 */
export function maskItem(o: {
	current: Mask | undefined;
	sample: string | number | undefined;
	set: (mask: Mask | undefined) => void;
	/** Says the mask in force is set where this can't take it off (FieldChoices.maskElsewhere). */
	elsewhere?: boolean;
}): MenuItem {
	const labels = {
		redact: t('menu.maskRedact'),
		ends: t('menu.maskEnds'),
		prefix: t('menu.maskPrefix'),
		email: t('menu.maskEmail')
	} satisfies Record<Mask, string>;
	const preview = (mask: Mask | undefined) => {
		if (o.sample === undefined) return undefined;
		return mask ? maskOne(o.sample, mask) : String(o.sample);
	};
	const line = (mask: Mask | undefined, label: string): MenuItem => ({
		label,
		checked: o.current === mask,
		note: preview(mask),
		onclick: () => o.set(mask)
	});
	return {
		group: t('menu.mask'),
		key: 'mask',
		items: [
			{ ...line(undefined, t('menu.maskNone')), disabled: o.elsewhere },
			...MASKS.map((m) => line(m, labels[m])),
			...(o.elsewhere ? [{ hint: t('menu.maskElsewhere') }] : []),
			{ hint: t('menu.maskHint') }
		]
	};
}

/**
 * Builds a column's New column accordion: the fields it can lend the table as columns of their
 * own, ticked while shown, then the formulas to start one from, each opening the formula box. One
 * list: each line's mark tells them apart (calculated, from a nested field, a formula).
 */
export function newColumnItems(
	fields: Parameters<typeof addColumnItems>[0],
	formulas?: { starts: FormulaStart[]; open: (start: FormulaStart) => void }
): MenuItem[] {
	const items: MenuItem[] = [
		...addColumnItems(fields),
		...(formulas?.starts ?? []).map((s): MenuItem => ({
			label: s.label,
			aligned: true,
			mark: { icon: IconSquareFunction, label: t('formula.label') },
			onclick: () => formulas!.open(s)
		}))
	];
	if (!items.length) return [];
	return [
		{ separator: true },
		{ group: t('formula.newColumn'), key: 'new-column', items }
	];
}

/** Lists the fields a column can lend the table as columns of their own, ticked while shown. */
function addColumnItems(
	fields: {
		label: string;
		/** Lists the groups to open first, outermost first: Message, Content, then Text. */
		groups: string[];
		/** Tells whether it is shown as a column of its own. */
		shown: boolean;
		/** Tells whether it is shown in full on a line under each row. */
		detail: boolean;
		/** The column it makes is calculated (a span, sum or count) rather than a field. */
		calculated: boolean;
		toggle: () => void;
		toggleDetail: () => void;
	}[]
): MenuItem[] {
	if (!fields.length) return [];
	type Node = {
		children: Map<string, Node>;
		field?: (typeof fields)[number];
	};
	const root: Node = { children: new Map() };
	for (const f of fields) {
		let node = root;
		// A leaf with no groups is a node of its own, named by itself.
		for (const g of [...f.groups, f.label]) {
			let next = node.children.get(g);
			if (!next) {
				next = { children: new Map() };
				node.children.set(g, next);
			}
			node = next;
		}
		node.field = f;
	}
	const leaf = (f: (typeof fields)[number]): MenuItem => ({
		label: f.label,
		// Either target added checks the line; the button says which one.
		checked: f.shown || f.detail,
		keepOpen: true,
		onclick: f.toggle,
		mark: f.calculated
			? { icon: IconCalculator, label: t('table.calculated') }
			: { icon: IconCornerDownRight, label: t('table.fromNestedField') },
		action: {
			label: t('menu.detailField', { field: f.label }),
			icon: IconPanelBottom,
			title: f.detail ? t('menu.detailOffTitle') : t('menu.detailTitle'),
			checked: f.detail,
			onclick: f.toggleDetail
		}
	});
	const render = (node: Node, path: string[]): MenuItem[] =>
		[...node.children].map(([label, child]) => {
			const key = [...path, label].join('/');
			if (child.children.size) {
				const items = render(child, [...path, label]);
				if (child.field) items.unshift(leaf(child.field));
				return {
					group: label,
					key,
					items
				};
			}
			if (!child.field)
				return {
					separator: true
				};
			return leaf(child.field);
		});
	return render(root, []);
}

/** Converts a money column by the rows' rate field; the rate's direction is the user's call. */
export function convertItems(o: {
	to: string | undefined;
	rateLabel: string;
	current: Conversion | undefined;
	viaRate: boolean;
	set: (c: Conversion | null) => void;
	rate: string;
}): MenuItem[] {
	const items: MenuItem[] = [
		{ separator: true },
		{
			heading: o.to
				? t('menu.convertTo', { currency: o.to })
				: t('menu.convert')
		},
		{
			label: t('menu.dontConvert'),
			checked: !o.current,
			onclick: () => o.set(null)
		},
		{
			label: `× ${o.rateLabel}`,
			checked: o.viaRate && !o.current?.divide,
			onclick: () => o.set({ to: o.to, rate: o.rate })
		},
		{
			label: `÷ ${o.rateLabel}`,
			checked: o.viaRate && !!o.current?.divide,
			onclick: () =>
				o.set({
					to: o.to,
					rate: o.rate,
					divide: true
				})
		}
	];
	if (o.current && !o.viaRate)
		items.push({
			label: t('menu.convertedByOptions'),
			checked: true,
			disabled: true,
			onclick: () => {}
		});
	return items;
}

/** Says what reading a column's first rows found: `all` read and none repeated, `first` the rows read, there being more. */
export type Uniqueness = 'all' | 'first' | false;

/** Reads the first `read` rows for uniqueAmong, stopping at the first empty or repeated value. */
const uniqueness = perColumn(
	(rows, column, read: number, title?: string, locale?: string): Uniqueness => {
		const seen = new Set<ValueText>();
		for (let i = 0; i < read; i++) {
			const key = valueKey(rows[i].cells[column], title, locale);
			if (key === '' || seen.has(key)) return false;
			seen.add(key);
		}
		return read === rows.length ? 'all' : 'first';
	}
);

/**
 * Tells whether the column's rows, up to sampleSize() of them, each hold a value and no two the
 * same. `all` where that is every row: certain, so what would only count the rows can go. `first`
 * where there are more, unread: an option, nothing hidden for it.
 */
export function uniqueAmong(
	rows: Row[],
	column: ColumnKey,
	title?: string,
	locale?: string
): Uniqueness {
	if (rows.length < 2) return false;
	const read = Math.min(rows.length, sampleSize());
	return uniqueness(rows, column, read, title, locale);
}

/**
 * Builds the footer total; one set by an option stays listed, checked, so it can be seen and turned off.
 * Nothing where no total would say anything (a column of unique text: counting it gives the rows).
 */
export function totalItems(o: {
	/** Holds the current total; null: turned off from the menu, over an option. */
	current: Aggregate | null | undefined;
	allowed: Aggregate[];
	label: (fn: Aggregate) => string;
	set: (fn: Aggregate | null) => void;
	/**
	 * Says every row's value is filled and none repeated (the menu's heading says so): counting them,
	 * or their distinct values, only gives the number of rows, so neither is offered.
	 */
	unique?: boolean;
}): MenuItem[] {
	const redundant = (a: Aggregate) =>
		!!o.unique && (a === 'count' || a === 'distinct') && o.current !== a;
	const listed =
		o.current && !o.allowed.includes(o.current)
			? [...o.allowed, o.current]
			: o.allowed;
	const options = listed.filter((a) => !redundant(a));
	if (!options.length && !o.current) return [];
	const option = (a: Aggregate) => ({
		label: o.label(a),
		checked: o.current === a,
		onclick: () => o.set(a)
	});
	// How the values spread gets a row of its own: one row of thirteen choices reads as a wall.
	const spread = options.filter((a) => STATISTICS.includes(a));
	return [
		{ separator: true },
		{
			label: t('menu.total'),
			options: [
				{
					label: t('menu.none'),
					checked: !o.current,
					onclick: () => o.set(null)
				},
				...options.filter((a) => !STATISTICS.includes(a)).map(option)
			]
		},
		...(spread.length
			? [{ label: t('menu.statistics'), options: spread.map(option) }]
			: [])
	];
}

/**
 * Lists every column, ticked while shown, with a button that shows it below its row instead; the last
 * visible one stays. Show all columns also ends cards (`cards`), which the toolbar turns on.
 */
export function columnsItems(o: {
	columns: { key: ColumnKey; label: string; shown: boolean; detail: boolean }[];
	hiddenCount: number;
	showAll: () => void;
	toggle: (c: ColumnKey) => void;
	toggleDetail: (c: ColumnKey) => void;
	cards: boolean;
	visibleCount: number;
}): MenuItem[] {
	// Always there, off while nothing is hidden: the list below doesn't jump when it comes and goes.
	const items: MenuItem[] = [
		{
			label: t('menu.showAllColumns'),
			disabled: !o.hiddenCount && !o.cards,
			keepOpen: true,
			onclick: o.showAll
		}
	];
	items.push({ heading: t('common.columns') });
	for (const c of o.columns) {
		const detail = c.shown && c.detail;
		items.push({
			label: c.label,
			checked: c.shown,
			keepOpen: true,
			// A table with no columns has nothing to right-click.
			disabled: c.shown && o.visibleCount <= 1,
			onclick: () => o.toggle(c.key),
			action: {
				label: t('menu.detailField', { field: c.label }),
				icon: IconPanelBottom,
				title: detail ? t('menu.detailOffTitle') : t('menu.detailTitle'),
				checked: detail,
				onclick: () => o.toggleDetail(c.key)
			}
		});
	}
	return items;
}
