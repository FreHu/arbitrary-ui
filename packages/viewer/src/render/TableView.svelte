<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import {
		addConvertedColumns,
		baseCurrency,
		detectRateField,
		type Conversion
	} from '@arbitrary-ui/core/infer/convert';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import {
		addProjectedColumns,
		leafPaths,
		betweenKey,
		isDurationPath,
		listLabel,
		listPaths,
		listProjection,
		projectionRoot,
		sinceKey,
		timeLabel,
		timeProjection
	} from '@arbitrary-ui/core/infer/project';
	import {
		asLabel,
		inSentence,
		keyLabel,
		type Label
	} from '@arbitrary-ui/core/infer/keys';
	import {
		encodedKind,
		isPrimitive,
		isSeries,
		isComparedColumn,
		joinNotes,
		isShortNumberList,
		KEY_COLUMN,
		NOTE_COLUMN,
		SMALL_TABLE,
		summarize,
		unwrap,
		VALUE_COLUMN,
		type PivotKind,
		columnKey,
		type ColumnKey,
		type Row,
		type RowKey
	} from '@arbitrary-ui/core/infer/shape';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { splitCandidates } from '@arbitrary-ui/core/infer/bars';
	import { refOf, resolveRef } from '@arbitrary-ui/core/infer/refs';
	import {
		aggregate,
		commonFields,
		GROUP_COUNT,
		MEASURE_KINDS,
		histogram,
		aggregatesFor,
		columnKind,
		type ColumnKind,
		numericRange,
		type Aggregate,
		rangePosition,
		sortRows,
		columnText,
		toCsv,
		toTsv,
		type RawText,
		type SortDir
	} from '@arbitrary-ui/core/infer/table';
	import {
		buildTree,
		groupSegments,
		visibleNodes,
		type TreeGroup,
		type TreeNode
	} from '@arbitrary-ui/core/infer/tree';
	import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
	import {
		EACH,
		matchingKeys,
		pathPattern,
		type ChartKind,
		type ColorScale,
		type Hint,
		type Path,
		pageSizeOf
	} from '@arbitrary-ui/core/infer/hints';
	import {
		finiteNumber,
		isEmpty,
		type Extent
	} from '@arbitrary-ui/core/infer/guards';
	import {
		currencyOf,
		formatValue,
		moneyOf,
		toDate,
		keyTooltip,
		nestedJson,
		opensBelow,
		type DateFormat
	} from '@arbitrary-ui/core/infer/values';
	import {
		bucketKey,
		bucketLabel,
		type DateBucket
	} from '@arbitrary-ui/core/infer/buckets';
	import {
		applyFilters,
		columnValueKeys,
		filterFromHint,
		hintFromFilter,
		type ColumnFilter,
		filtersNothing,
		leaveOut,
		toggleValues,
		valueKey
	} from '@arbitrary-ui/core/infer/filters';
	import EmptyValue from './EmptyValue.svelte';
	import { copyText } from './clipboard';
	import { downloadText } from './download';
	import FilterChips from './FilterChips.svelte';
	import FilterMenu from './FilterMenu.svelte';
	import GroupedTable from './GroupedTable.svelte';
	import JsonDocument from './JsonDocument.svelte';
	import MaximizeButton from './MaximizeButton.svelte';
	import Pager from './Pager.svelte';
	import './palette.css';
	import { PinOffsets } from './pins.svelte';
	import {
		columnWindow,
		estimateWidth,
		MIN_COLUMN_WIDTH,
		WINDOW_FROM
	} from './column-window';
	import { WindowedColumns } from './column-window.svelte';
	import { scaleFill, scaleLayer } from './scale';
	import { TableSearch } from './table-search.svelte';
	import { RowSelection } from './selection.svelte';
	import { ColumnFilters } from './filters.svelte';
	import { flaggedCount, pivotDiffs, signedChange } from './comparison';
	import { scatterPoints } from './scatter-points';
	import TotalsRow from './TotalsRow.svelte';
	import {
		columnHint,
		hintedOrder,
		mixedChipColumns,
		pinnedToEdges,
		rareColumns,
		withConversions,
		withProjections as orderWithProjections,
		type HintContext,
		type PinSide
	} from './table-columns';
	import {
		addColumnItems,
		filterItem,
		colourItem,
		columnHeaderActions,
		columnItem,
		columnsItems,
		convertItems,
		copyItem,
		datesItem,
		rowsItem,
		sortItem,
		totalItems
	} from './table-menu';
	import ContextMenu from './ContextMenu.svelte';
	import type { MenuItem } from './menu';
	import IconCalculator from '~icons/lucide/calculator';
	import IconCornerDownRight from '~icons/lucide/corner-down-right';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import SpriteIcon from './SpriteIcon.svelte';
	import IconChevronUp from '~icons/lucide/chevron-up';
	import IconColumns from '~icons/lucide/columns-3';
	import IconListChecks from '~icons/lucide/list-checks';
	import IconSearch from '~icons/lucide/search';
	import IconTriangleAlert from '~icons/lucide/triangle-alert';
	import IconX from '~icons/lucide/x';
	import { maximize } from './maximize';
	import {
		aggregateLabel,
		ARIA_SORT,
		BUTTON,
		cellLayout,
		ICON_BUTTON,
		PAGE_SIZES,
		PIN_INDEX,
		PIN_SELECT,
		toggleIn,
		type Delta,
		type Strip,
		type Total
	} from './table-view';
	import {
		countFormatter,
		hintAt,
		inTable,
		invalidTitle,
		missingColumnsTitle,
		layoutKey,
		markInTable,
		pathAttr,
		revealBelow,
		settings
	} from './context';
	import Primitive from './Primitive.svelte';
	import HistogramChart from './HistogramChart.svelte';
	import ScatterChart from './ScatterChart.svelte';
	import Sparkline from './Sparkline.svelte';
	import { edgeTable, pairedColumns } from '@arbitrary-ui/core/infer/graph';
	import GraphView from './GraphView.svelte';

	import Value from './Value.svelte';

	let {
		columns: columnsProp,
		rows: rowsProp,
		path = [],
		hint,
		depth = 0,
		labels,
		groupable = true,
		columnOverrides,
		pivot = false,
		segments,
		nested: nestedProp,
		belowToolbar,
		previous,
		onlyIn,
		calculated
	}: {
		columns: ColumnKey[];
		rows: Row[];
		path?: Path;
		hint?: Hint;
		depth?: number;
		/** Header names for synthetic columns, e.g. a grouped view's counts. */
		labels?: Record<string, string>;
		/** False for a grouped view's own table, which shouldn't be grouped again. */
		groupable?: boolean;
		/** Hints layered over the resolved ones, e.g. a grouped view's already-converted sums. */
		columnOverrides?: Record<string, Hint>;
		/** Rows are key paths and columns e.g. languages: absent cells are "missing", the footer counts coverage. */
		pivot?: PivotKind | false;
		/** Pivot only: each row key's path segments, for showing keys as a tree. */
		segments?: Map<string, string[]>;
		/** Set by a grouped view for its own table, which sits where the table would, not in a row. */
		nested?: boolean;
		/** Between the toolbar and the table: a grouped view's grouping bar and chart. */
		belowToolbar?: Snippet;
		/** A diff's changed cells, by row: what each held before, shown struck through. */
		previous?: Map<RowKey, Record<string, unknown>>;
		/** A diff's rows only one side has: totals count them on that side only. */
		onlyIn?: Map<RowKey, 'before' | 'after'>;
		/** Columns the caller calculated, e.g. a grouped view's counts and sums: marked as such. */
		calculated?: ColumnKey[];
	} = $props();

	/*
	 * Rows and columns are copied into this table's own state before the derived values read them.
	 * When the rows a parent passes change, Svelte walks everything that depends on them, path by
	 * path and without remembering what it has seen. Through a table nested in a table nested in a
	 * table those paths multiply: a group opened inside a grouped list froze the page for two
	 * minutes on every re-render. The copy ends each walk at this table's edge.
	 */
	let inputRows = $state.raw(untrack(() => rowsProp));
	let baseColumns = $state.raw(untrack(() => columnsProp));
	$effect.pre(() => {
		inputRows = rowsProp;
	});
	$effect.pre(() => {
		baseColumns = columnsProp;
	});

	const s = settings();
	/** Inside another table's opened row: that table scrolls, this one just grows. */
	const nested = untrack(() => nestedProp) ?? inTable();
	markInTable();

	/** Per-column hint, resolved for "any row" so index-specific rules don't hit whole columns. */
	function resolveColumnHint(c: ColumnKey): Hint | undefined {
		const resolved =
			c === KEY_COLUMN || c === VALUE_COLUMN
				? undefined
				: hintAt(s, [...path, EACH, c]);
		const extra = columnOverrides?.[c];
		return extra ? { ...resolved, ...extra } : resolved;
	}
	/** This table's place in the document; tables in every row of a list share one layout. */
	const layout = layoutKey(
		untrack(() => path),
		untrack(() => groupable) ? '' : 'grouped'
	);
	const saved = untrack(() => s.layouts.get(layout));
	/**
	 * Projected columns pull a nested field up into the table, e.g. `customer.name`. They come
	 * from dotted paths in a `columns` hint or from the right-click menu.
	 */
	let userProjections = $state<string[]>(saved?.projections ?? []);
	const projections = $derived(
		[
			...new Set([
				...(hint?.columns ?? []),
				...(hint?.add ?? []),
				...userProjections
			])
		]
			.map(columnKey)
			.filter((p) => !baseColumns.includes(p) && projectionRoot(p, baseColumns))
	);
	/** Pulled up by the hints rather than the menu. */
	const hintedProjections: string[] = $derived([
		...(hint?.columns ?? []),
		...(hint?.add ?? [])
	]);
	const projected = $derived(addProjectedColumns(inputRows, projections));
	const withProjections = $derived(
		orderWithProjections(baseColumns, projections)
	);
	/** The object a projected cell came from, so its siblings (e.g. `currency`) apply. */
	const parentOf = (row: Row, c: ColumnKey) =>
		projected.parents.get(row.key)?.get(c) ?? row.cells;
	/** A joined list's items, each formatted like its field; undefined for other cells. */
	function listShown(row: Row, c: ColumnKey): string | undefined {
		const values = projected.items.get(row.key)?.get(c);
		const list = values && listProjection(c);
		if (!list) return undefined;
		const field = list.field.at(-1);
		const parent = parentOf(row, c);
		return values
			.map((v) => formatValue(field, v, parent, s.format).text)
			.join(', ');
	}

	const baseHints = $derived(
		new Map<string, Hint | undefined>(
			withProjections.map((c) => {
				const hint = resolveColumnHint(c);
				// Time between dates comes out in milliseconds: shown as a duration, "1.5 d".
				return [
					c,
					isDurationPath(c) ? { format: 'duration' as const, ...hint } : hint
				];
			})
		)
	);

	/** Menu choices of date style per column, layered over the hints. */
	const userDateFormats = new SvelteMap<string, DateFormat>();
	/** A column whose first values format as dates. */
	function isDateColumn(c: ColumnKey): boolean {
		let seen = 0;
		for (const r of rows) {
			const v = r.cells[c];
			if (isEmpty(v)) continue;
			if (
				formatValue(c, v, r.cells, s.format, baseHints.get(c)).kind !== 'date'
			)
				return false;
			if (++seen >= 5) break;
		}
		return seen > 0;
	}

	/** Menu choices; `null` turns off a conversion that came from a hint. */
	const userConversions = new SvelteMap<string, Conversion | null>();
	const conversionOf = (c: ColumnKey) =>
		userConversions.has(c)
			? (userConversions.get(c) ?? undefined)
			: baseHints.get(c)?.convert;
	const conversions = $derived(
		new Map(
			withProjections.flatMap((c) => {
				const conv = conversionOf(c);
				return conv ? [[c, conv] as [string, Conversion]] : [];
			})
		)
	);
	/** Each conversion adds a column beside its source, e.g. `amount_EUR`; the source is left as is. */
	const converted = $derived(addConvertedColumns(projected.rows, conversions));
	const rows = $derived(converted.rows);
	const convertedFrom = $derived(
		new Map([...converted.columns].map(([src, key]) => [key, src]))
	);
	const allColumns = $derived(
		withConversions(withProjections, converted.columns)
	);
	const mixedChips = $derived(
		mixedChipColumns(
			inputRows.slice(0, 200),
			withProjections,
			(c) => baseHints.get(c),
			s.format
		)
	);
	const columnHints = $derived.by(() => {
		const o: HintContext = {
			pivot,
			format: s.format,
			base: (c) => baseHints.get(c),
			resolve: resolveColumnHint,
			mixedChips,
			dateStyle: (c) => userDateFormats.get(c),
			convertedFrom,
			conversions
		};
		return new Map(allColumns.map((c) => [c as string, columnHint(c, o)]));
	});
	/** GraphQL's `__typename` with one value in every row says nothing a column should repeat. */
	const sameTypename = $derived.by(() => {
		const first = inputRows[0]?.cells.__typename;
		return inputRows.every((r) => r.cells.__typename === first);
	});
	/** The table's columns, in hint order, hidden ones too (see isHidden): the column menu lists them all. */
	const available = $derived.by(() => {
		const ordered = hintedOrder(
			allColumns,
			hint?.columns,
			converted.columns,
			hint?.order
		);
		return ordered.filter(
			(c) =>
				// A .NET `$id` only exists for `$ref`s to find; links name their target instead.
				!(c === '$id' && s.ids.size) && !(c === '__typename' && sameTypename)
		);
	});
	/** Hidden (`true`) or shown from the menu: over the hints, and the rare-column rule. */
	const userHidden = new SvelteMap<string, boolean>(saved?.hidden);
	/**
	 * The data's own columns that few rows fill, hidden to start with (rareColumns); added ones
	 * (conversions, projections) aren't in the rows yet.
	 */
	const rare = untrack(() => new Set(rareColumns(inputRows, baseColumns)));
	/** Hidden: by the menu, else by the hints, else as a rare column. Listed in the menu either way. */
	const isHidden = (c: ColumnKey) =>
		userHidden.get(c) ?? columnHints.get(c)?.hidden ?? rare.has(c);
	/** Pins from the menu; a hint's `pinned` otherwise, and a comparison's key column. */
	const userPins = new SvelteMap<string, PinSide | false>(saved?.pins);
	/** Detail columns from the menu; a hint's `detail` otherwise. */
	const userDetails = new SvelteMap<string, boolean>(saved?.details);
	/** Widths in px a column's edge was dragged to; `null`, fitted to its content by a double-click. */
	const userWidths = new SvelteMap<string, number | null>(saved?.widths);
	// Kept outside the table, so it survives the table being closed and opened again.
	$effect(() => {
		s.layouts.set(layout, {
			projections: userProjections,
			hidden: [...userHidden],
			pins: [...userPins],
			details: [...userDetails],
			widths: [...userWidths]
		});
	});
	/** Shown in full on a line under each row instead of in a column of its own. */
	const isDetail = (c: ColumnKey) =>
		userDetails.get(c) ?? columnHints.get(c)?.detail ?? false;
	const pinSide = (c: ColumnKey): PinSide | undefined => {
		if (isDetail(c)) return undefined;
		const p =
			userPins.get(c)
			?? columnHints.get(c)?.pinned
			?? (!!pivot && c === KEY_COLUMN);
		return p === true ? 'left' : p || undefined;
	};
	/**
	 * Every column, detail ones last: search, sorting and filters see them all, while the header
	 * and the cells stop before the details (see `details`), so indexes into this stay aligned.
	 */
	const columns = $derived.by(() => {
		const ordered = pinnedToEdges(
			available.filter((c) => !isHidden(c)),
			pinSide
		);
		return [
			...ordered.filter((c) => !isDetail(c)),
			...ordered.filter(isDetail)
		];
	});
	const details = $derived(columns.filter(isDetail));
	const pinnedCount = $derived(
		columns.filter((c) => pinSide(c) === 'left').length
	);
	const pinnedRightCount = $derived(
		columns.filter((c) => pinSide(c) === 'right').length
	);
	const hiddenCount = $derived(available.length - columns.length);

	const aggLabel = (fn: Aggregate, c: ColumnKey) =>
		aggregateLabel(fn, kindOf(c) === 'date');
	/** Menu choices; `null` turns off an aggregate that came from a hint. */
	const userAggregates = new SvelteMap<string, Aggregate | null>();
	/** Colour scales from the menu; `null` turns off one a hint set. */
	const userScales = new SvelteMap<string, ColorScale | null>();
	const scaleOf = (c: ColumnKey): ColorScale | undefined =>
		userScales.has(c)
			? (userScales.get(c) ?? undefined)
			: columnHints.get(c)?.scale;
	/** A cell's colour by value (see scale.ts), for the cells of a column with a scale. */
	function cellScale(
		c: ColumnKey,
		v: unknown,
		t: number | undefined,
		range: Extent | undefined
	): string | undefined {
		const scale = scaleOf(c);
		if (!scale || t === undefined || !range) return undefined;
		const n = typeof v === 'bigint' ? Number(v) : (v as number);
		return scaleLayer(scaleFill(scale, n, t, range));
	}
	const aggregateOf = (c: ColumnKey) => {
		if (userAggregates.has(c)) return userAggregates.get(c);
		// The hint's total moved to the converted column; summing mixed currencies is noise.
		if (converted.columns.has(c)) return undefined;
		// In a pivot, how many keys each column fills is the first question.
		if (pivot === 'missing' && isComparedColumn(c))
			return columnHints.get(c)?.aggregate ?? 'count';
		return columnHints.get(c)?.aggregate;
	};
	const rateField = $derived(detectRateField(inputRows));

	function ownLabel(c: ColumnKey) {
		if (c === KEY_COLUMN) return t('table.key');
		if (c === VALUE_COLUMN) return t('table.value');
		if (c === NOTE_COLUMN) return t('table.note');
	}
	/** A column's heading: given by the caller, ours, a derived column's, or its hint's or key's. */
	function labelOf(c: ColumnKey): Label {
		const given = labels?.[c] ?? ownLabel(c) ?? derivedLabel(c);
		return given === undefined
			? keyLabel(c, s.format, columnHints.get(c)?.label)
			: asLabel(given);
	}

	/** A field's heading as its own column would show it. */
	const fieldLabel = (k: string) =>
		keyLabel(k, s.format, baseHints.get(k)?.label);

	/** A projection's name in its source column's menu, where that column goes without saying. */
	function menuLabel(p: ColumnKey, column: ColumnKey): string {
		const list = listProjection(p);
		if (list) {
			if (list.of === 'count') return t('table.countOfItems');
			const field = list.field.map(fieldLabel).join(' · ');
			if (list.of === 'sum') return t('table.sumOf', { column: field });
			if (list.of === 'span') return t('table.fieldSpan', { field });
			return field;
		}
		const time = timeProjection(p);
		if (time)
			return time.of === 'since'
				? t('table.timeSincePrevious')
				: t('table.timeUntil', { field: fieldLabel(time.to) });
		return keyLabel(p.slice(column.length + 1), s.format);
	}

	/** A list or time projection's own heading, unless a hint names it or names are shown raw. */
	function derivedLabel(c: ColumnKey): string | undefined {
		if (columnHints.get(c)?.label || s.format.keys === 'names')
			return undefined;
		const list = listProjection(c);
		if (list) return listLabel(list, fieldLabel);
		const time = timeProjection(c);
		if (time) return timeLabel(time, fieldLabel);
	}

	/**
	 * Grouping and chart as the hint sets them, until the user picks; a changed hint (edited, or
	 * another document with the same columns) applies again. Primitives, so a new hint object
	 * with the same values leaves the user's choice alone.
	 */
	const hintedGroup = $derived(hint?.groupBy);
	const hintedChart = $derived(hint?.chart);
	const hintedSplit = $derived(hint?.split);
	const hintedMeasure = $derived(hint?.measure);
	let groupBy = $derived<ColumnKey | undefined>(hintedGroup);
	const activeGroup = $derived(
		groupBy && available.includes(groupBy) ? groupBy : undefined
	);
	/** The user's period for grouping a date column; unset picks one from the dates' span. */
	let dateBucket = $state<DateBucket | 'exact'>();

	/**
	 * A money column whose rows don't share one currency, so its sums add unlike amounts. Judged on
	 * the rows that are summed: filtered to EUR, a column of mixed currencies sums plainly.
	 */
	function mixedMoney(c: ColumnKey, of: Row[] = filtered): boolean {
		if (of.length === 0) return false;
		const probe = 1;
		const shared = formatValue(
			c,
			probe,
			commonFields(of),
			s.format,
			columnHints.get(c)
		);
		const first = formatValue(
			c,
			probe,
			of[0].cells,
			s.format,
			columnHints.get(c)
		);
		return shared.kind === 'money' && shared.text !== first.text;
	}

	/**
	 * The grouped table can't resolve a converted column's hints by path, so hand them over; its
	 * group rows carry per-currency rate fields, so their sources must not be converted again.
	 */
	const groupOverrides = $derived(
		Object.fromEntries([
			...[...convertedFrom.keys()].map((key) => [
				key,
				columnHints.get(key) ?? {}
			]),
			...[...conversions.keys()].map((src) => [src, { convert: undefined }])
		])
	);

	let chart = $derived<ChartKind | undefined>(hintedChart);
	let split = $derived<ColumnKey | undefined>(hintedSplit);
	let pieMeasure = $derived(hintedMeasure ?? GROUP_COUNT);

	const measureOf = (r: Row, key: string) => finiteNumber(r.cells[key]) ?? NaN;

	let menu = $state<{
		x: number;
		y: number;
		column?: ColumnKey;
		cell?: unknown;
		/** The right-clicked cell's row, which formats its value (a currency beside an amount). */
		cells?: Row['cells'];
		/** Opened from the toolbar's columns button: only the column list. */
		columns?: true;
	}>();
	// Derived so check marks follow toggles while the menu stays open.
	const menuItems = $derived.by(() => {
		if (!menu) return [];
		return menu.columns
			? columnList()
			: buildMenu(menu.column, menu.cell, menu.cells);
	});

	function columnMenu(
		e: MouseEvent,
		column: ColumnKey | undefined,
		cell?: unknown,
		cells?: Row['cells']
	) {
		e.preventDefault();
		menu = { x: e.clientX, y: e.clientY, column, cell, cells };
	}

	/**
	 * The column's filter line: filtering to the right-clicked value or away from it, and
	 * clearing what the column has.
	 */
	function filterLine(
		column: ColumnKey,
		cell: unknown,
		cells: Row['cells'] | undefined
	): MenuItem | undefined {
		if (!available.includes(column)) return undefined;
		const current = filters.shown.get(column);
		const line = {
			filtered: current && filters.describe(column, current),
			clear: () => filters.set(column, undefined)
		};
		if (!cells) return filterItem(line);
		const shown = () =>
			formatValue(column, cell, cells, s.format, columnHints.get(column)).text;
		const kind = kindOf(column);
		if (kind === 'measure') {
			const n = finiteNumber(cell);
			if (n === undefined) return filterItem(line);
			return filterItem({
				...line,
				cell: {
					value: shown(),
					only: () => filters.set(column, { kind: 'range', min: n, max: n }),
					without: () => filters.set(column, leaveOut(current, n))
				}
			});
		}
		if (kind === 'date') {
			const d = toDate(cell);
			if (!d) return filterItem(line);
			const day = bucketKey(d, 'day', s.format.timeZone);
			return filterItem({
				...line,
				cell: {
					value: bucketLabel(day, 'day', s.format.locale),
					only: () =>
						filters.set(column, { kind: 'dates', from: day, to: day }),
					without: () => filters.set(column, leaveOut(current, day))
				}
			});
		}
		const key = valueKey(cell);
		const all = columnValueKeys(rows, column);
		let value: string = key;
		if (key === '') value = t('common.empty');
		else if (isPrimitive(cell)) value = shown();
		return filterItem({
			...line,
			cell: {
				value,
				only: () =>
					filters.set(column, { kind: 'values', keep: new Set([key]) }),
				// Adds to what the column already leaves out; if that would leave nothing, all but this.
				without: () => {
					const left = toggleValues(current, all, [key], false);
					filters.set(
						column,
						left && filtersNothing(left)
							? toggleValues(undefined, all, [key], false)
							: left
					);
				}
			}
		});
	}

	/**
	 * The column's actions, sort and display choices first; copying after; columns to project
	 * from it last, as the list can run long. A small table has no toolbar, so selecting,
	 * maximizing and the column list come here instead.
	 */
	function buildMenu(
		column: ColumnKey | undefined,
		cell: unknown,
		cells: Row['cells'] | undefined
	): MenuItem[] {
		const items: MenuItem[] = [];
		// Named once at the top, so the actions below don't each repeat it.
		if (column) {
			const filterHere = filterLine(column, cell, cells);
			items.push(
				{
					title: labelOf(column),
					actions: columnHeaderActions({
						canHide: columns.length > 1,
						hide: () => userHidden.set(column, true),
						pinned: pinSide(column),
						pin: (side) => userPins.set(column, side),
						detail: isDetail(column),
						toggleDetail: () => userDetails.set(column, !isDetail(column))
					})
				},
				// First under the title: the one click a right-clicked value is most often for.
				...(filterHere ? [filterHere] : []),
				...columnSections(column)
			);
		}
		// The column's values from the rows on offer: the selection if any, else all matching.
		const of = sel.on && sel.rows.length ? sel.rows : sorted;
		const cellText = isPrimitive(cell)
			? String(cell ?? '')
			: stringify(cell, 2);
		items.push(
			{ separator: true },
			copyItem({
				value: cell === undefined ? undefined : cellText,
				copy: (s) => void copyText(s, box),
				column:
					column && ((sep) => void copyText(columnText(of, column, sep), box)),
				csv: {
					copy: () => void copyText(csvText(), box),
					download: () => downloadCsv()
				}
			})
		);
		if (!toolbar)
			items.push(
				rowsItem({
					selecting: sel.on,
					onselecting: () => sel.setOn(!sel.on),
					maximized,
					onmaximized: () => setMaximized(!maximized)
				}),
				{ separator: true },
				...columnList()
			);
		if (column) items.push(...addColumnItems(addableFields(column)));
		return items;
	}

	function columnList(): MenuItem[] {
		return columnsItems({
			columns: available.map((c) => ({
				key: c,
				label: labelOf(c),
				shown: !isHidden(c)
			})),
			hiddenCount,
			showAll: () => {
				for (const c of available) userHidden.set(c, false);
			},
			toggle: (c) => userHidden.set(c, !isHidden(c)),
			visibleCount: columns.length
		});
	}

	function graphMenu(column: ColumnKey) {
		const shown = !!graphEnds?.includes(column);
		const pair =
			shown && graphEnds
				? { ends: graphEnds, tree: !!graph?.tree }
				: graphPair(column);
		if (!pair) return undefined;
		return {
			label: graphTitle(pair.ends, pair.tree),
			shown,
			toggle: () => (graphEnds = shown ? undefined : pair.ends)
		};
	}

	/** "Graph: Origin → Destination" for links, "Tree: Object ID → Parent ID" for rows pointing at their parent. */
	const graphTitle = ([from, to]: [ColumnKey, ColumnKey], tree: boolean) =>
		t(tree ? 'table.treeTitle' : 'table.graphTitle', {
			from: labelOf(from),
			to: labelOf(to)
		});

	function groupOn(column: ColumnKey) {
		groupBy = column;
		dateBucket = undefined;
		query = '';
	}

	/** The menu's sections about one column: actions, sort, colour, dates, conversion, totals. */
	function columnSections(column: ColumnKey): MenuItem[] {
		const isNumber = numeric[columns.indexOf(column)];
		const items: MenuItem[] = [
			columnItem({
				filtered: filters.shown.has(column),
				// Opens where the menu was; the menu closes on click.
				filter: () => menu && filters.open(column, menu.x, menu.y),
				group: groupable ? () => groupOn(column) : undefined,
				expand: expandAll(column),
				histogram: isNumber
					? {
							shown: histColumn === column,
							toggle: () =>
								(histColumn = histColumn === column ? undefined : column)
						}
					: undefined,
				graph: graphMenu(column),
				scatter:
					isNumber && numberColumns.length > 1
						? {
								shown: scatterOf?.x === column,
								toggle: () =>
									(scatterOf =
										scatterOf?.x === column
											? undefined
											: {
													x: column,
													// The next number column, wrapping round: columns tend to sit by what they relate to.
													y: numberColumns[
														(numberColumns.indexOf(column) + 1)
															% numberColumns.length
													]
												})
							}
						: undefined,
				remove: userProjections.includes(column)
					? () =>
							(userProjections = userProjections.filter((p) => p !== column))
					: undefined
			}),
			sortItem({
				dir: activeSort?.column === column ? activeSort.dir : undefined,
				sortedBy: activeSort && labelOf(activeSort.column),
				sort: (dir) => (dir ? setSort(column, dir) : setSort(undefined))
			})
		];
		const range = ranges[columns.indexOf(column)];
		if (range && kindOf(column) === 'measure')
			items.push(
				colourItem(range, scaleOf(column), (s) => userScales.set(column, s))
			);
		if (isDateColumn(column))
			items.push(
				datesItem(columnHints.get(column)?.dateFormat ?? 'auto', (style) =>
					userDateFormats.set(column, style)
				)
			);
		if (
			rateField
			&& column !== rateField
			&& !convertedFrom.has(column)
			&& isNumber
		) {
			const current = conversionOf(column);
			items.push(
				...convertItems({
					to: baseCurrency(rows, rateField),
					rateLabel: labelOf(rateField),
					current,
					viaRate: current?.rate === rateField,
					rate: rateField,
					set: (c) => userConversions.set(column, c)
				})
			);
		}
		items.push(
			...totalItems({
				current: aggregateOf(column),
				allowed: aggregatesFor(kindOf(column)),
				label: (fn) => aggLabel(fn, column),
				set: (fn) => userAggregates.set(column, fn),
				unique: everyValueUnique(column)
			})
		);
		return items;
	}

	/** Every row holds a value in the column and no two the same, as the filter's checklist counts them. */
	function everyValueUnique(column: ColumnKey) {
		if (rows.length < 2) return undefined;
		const keys = columnValueKeys(rows, column);
		if (keys.length !== rows.length || keys.includes('' as RawText))
			return undefined;
		return { n: fmtCount(rows.length), count: rows.length };
	}

	/**
	 * Fields a column can lend the table as columns of their own: an object's fields, a list's
	 * items' fields joined or summed and their count, and for a date column the time since the
	 * previous row's and until each other date column's.
	 */
	function addableFields(column: ColumnKey) {
		if (!baseColumns.includes(column)) return [];
		const dated = isDateColumn(column);
		const paths = [
			...leafPaths(inputRows, column),
			...listPaths(inputRows, column),
			...(dated
				? [
						sinceKey(column),
						...baseColumns
							.filter((o) => o !== column && isDateColumn(o))
							.map((o) => betweenKey(column, o))
					]
				: [])
		];
		return paths.map((p) => {
			const shown = projections.includes(p) && !isHidden(p);
			return {
				label: menuLabel(p, column),
				shown,
				toggle: () => {
					if (shown) {
						if (userProjections.includes(p))
							userProjections = userProjections.filter((x) => x !== p);
						else userHidden.set(p, true);
					} else {
						userHidden.set(p, false);
						if (!projections.includes(p))
							userProjections = [...userProjections, p];
					}
				}
			};
		});
	}

	function setSort(column: ColumnKey | undefined, dir: SortDir = 'asc') {
		sort = column ? { column, dir } : null;
		page = 0;
	}

	let query = $state('');
	/** The reader's sort; unset follows the hints', `null` is none. */
	let sort = $state<{ column: ColumnKey; dir: SortDir } | null>();
	/** A pivot's tree pages by many lines; any other table by 25, which most fit on one page. */
	function defaultPageSize() {
		return pivot && segments ? 100 : 25;
	}
	let pageSize = $state(untrack(() => pageSizeOf(hint) ?? defaultPageSize()));
	$effect(() => {
		const size = pageSizeOf(hint);
		if (size && size !== untrack(() => pageSize)) pageSize = size;
	});
	const pageSizes = $derived(
		[...new Set([...PAGE_SIZES, pageSize])].sort((a, b) => a - b)
	);
	let page = $state(0);
	/** The scroll box's inner width, scrollbar excluded: an open detail row fills exactly this. */
	let boxWidth = $state(0);
	const small = $derived(rows.length <= SMALL_TABLE);
	/** A list of bare values has no field that names its rows, so show the index. */
	const showIndex = $derived(
		columns.length === 1 && columns[0] === VALUE_COLUMN
	);
	/** The scrolling box around the table; focused while selecting, so the keys reach it. */
	let box = $state<HTMLDivElement>();
	/** Selection mode: a checkbox column, keyboard navigation, actions on the selection. */
	const sel = new RowSelection({
		rows: () => navRows,
		lineOf: (key) => lineIndex.get(key),
		pageSize: () => pageSize,
		goToPage: (p) => (page = p),
		box: () => box
	});
	/**
	 * Another page from the pager starts at its first row: clicked at the bottom of a page, the
	 * next one would show its own bottom. Scrolls only as far as it takes, the box first.
	 */
	async function toPage(p: number) {
		page = p;
		await tick();
		if (!box) return;
		box.scrollTop = 0;
		box.querySelector('tbody .au-row')?.scrollIntoView({ block: 'nearest' });
	}
	/** Shown over the whole window (see maximize.ts). */
	let maximized = $state(false);
	/** The page size before maximizing, given back on restore unless the user picked another. */
	let sizeBefore: number | undefined;
	const MAXIMIZED_PAGE = 100;
	function setMaximized(on: boolean) {
		if (on === maximized) return;
		maximized = on;
		if (on) {
			sizeBefore = pageSize;
			// A window's worth of rows rather than the inline view's few.
			if (pageSize < MAXIMIZED_PAGE) pageSize = MAXIMIZED_PAGE;
		} else {
			if (sizeBefore !== undefined && pageSize === MAXIMIZED_PAGE)
				pageSize = sizeBefore;
			sizeBefore = undefined;
		}
		page = 0;
	}
	/** Each row's open cell: several rows can be open at once, each showing one of its cells. */
	const expanded = new SvelteMap<RowKey, ColumnKey>();

	/**
	 * Pivot only: per row, the cells worth a look. A `differs` pivot flags values that disagree
	 * with the majority; a `missing` pivot (translations) flags the columns lacking the key.
	 */
	const diffs = $derived(
		pivot
			? pivotDiffs(rows, columns.filter(isComparedColumn), pivot)
			: undefined
	);
	const diffCount = $derived(diffs ? flaggedCount(diffs) : 0);
	let differencesOnly = $state(false);
	const differs = (r: Row) => (diffs?.get(r.key)?.size ?? 0) > 0;
	/** The toggle names what a translation pivot lacks, or where environments differ. */
	const diffToggleLabel = $derived.by(() => {
		const missing = pivot === 'missing';
		if (diffCount === 0)
			return missing ? t('table.nothingMissing') : t('table.noDifferences');
		const n = fmtCount(diffCount);
		return missing
			? t('table.missingOnly', { n })
			: t('table.differencesOnly', { n });
	});

	/** The filters the column hints open the table with. */
	const hintedFilters: ReadonlyMap<ColumnKey, ColumnFilter> = $derived(
		new Map(
			available.flatMap((c) => {
				const h = columnHints.get(c)?.filter;
				const f =
					h && filterFromHint(h, kindOf(c), () => columnValueKeys(rows, c));
				return f ? [[c, f] as const] : [];
			})
		)
	);
	/** Per-column filters (the header's funnel) and the popup that edits one. */
	const filters = new ColumnFilters({
		available: () => available,
		rows: () => rows,
		kindOf: (c) => kindOf(c),
		format: () => s.format,
		shown: (c, v, cells) =>
			formatValue(c, v, cells, s.format, columnHints.get(c)).text,
		hinted: () => hintedFilters
	});
	/** Every row of a small table is visible, so search and paging would be noise. */
	const toolbar = $derived(
		!small || !!pivot || filters.shown.size > 0 || sel.on || maximized
	);
	// Search goes over the table's own rows, so its index lasts while column filters come and go;
	// they and the differences toggle narrow what it matched. A big table's matches stream in.
	const tableSearch = new TableSearch();
	$effect(() => () => tableSearch.stop());
	const searched = $derived(
		tableSearch.results(rows, columns, query, s.format)
	);
	const filtered = $derived(
		applyFilters(
			differencesOnly && diffs ? searched.rows.filter(differs) : searched.rows,
			filters.active,
			s.format.timeZone
		)
	);

	/** A diff's matching rows as each side has them, for totals that compare. */
	const sides = $derived(
		previous
			&& onlyIn && {
				after: filtered.filter((r) => onlyIn.get(r.key) !== 'before'),
				before: filtered
					.filter((r) => onlyIn.get(r.key) !== 'after')
					.map((r) =>
						previous.has(r.key)
							? { ...r, cells: { ...r.cells, ...previous.get(r.key) } }
							: r
					)
			}
	);
	/** Footer totals over every matching row, not just the visible page; a diff's over the rows after. */
	const totals = $derived.by((): (Total | undefined)[] | undefined => {
		if (!columns.some((c) => aggregateOf(c))) return undefined;
		const shared = commonFields(filtered);
		return columns.map((c) => {
			const fn = aggregateOf(c);
			if (!fn) return undefined;
			const v = aggregate(sides?.after ?? filtered, c, fn);
			if (v === undefined) return { fn, text: '—' };
			const old = sides && aggregate(sides.before, c, fn);
			if (fn === 'count' || fn === 'distinct')
				return {
					fn,
					text: formatValue('count', v, undefined, s.format).text,
					delta: signed('count', old, v)
				};
			const hint = columnHints.get(c);
			const f = formatValue(c, v, shared, s.format, hint);
			// A money total formats differently with the first row's currency than with the shared
			// fields only when rows disagree on currency; then the sum is not one amount.
			const first =
				filtered[0] && formatValue(c, v, filtered[0].cells, s.format, hint);
			const mixed = f.kind === 'money' && first?.text !== f.text;
			const delta =
				mixed || kindOf(c) === 'date' ? undefined : signed(c, old, v, shared);
			return { fn, text: f.text, mixed, delta };
		});
	});
	// The component outlives its data (switching examples reuses it), so state naming a column
	// the current data doesn't have is ignored rather than shown as an empty sort or detail row.
	// `null`: the reader cleared the hinted sort.
	const activeSort = $derived.by(() => {
		const hinted = hint?.sort && { column: hint.sort.by, dir: hint.sort.dir };
		const on = sort === undefined ? hinted : sort;
		return on && columns.includes(on.column) ? on : undefined;
	});

	/**
	 * One option as the reader set it (`undefined` untouched, `null` turned off) against the
	 * hints': setting it writes it on this exact path, which outranks the file's other keys;
	 * turning it off takes it off every key that gives it here.
	 */
	function edit(
		at: Path,
		option: keyof Hint,
		mine: unknown,
		hinted: unknown
	): HintEdit[] {
		if (mine === undefined) return [];
		const value = mine ?? undefined;
		if (JSON.stringify(value) === JSON.stringify(hinted)) return [];
		// A row's index as every row's (`[]`): the tables opened in a list's rows share one layout.
		if (value !== undefined)
			return [
				{
					pattern: pathPattern(
						at.map((p) => (typeof p === 'number' ? EACH : p))
					),
					option,
					value
				}
			];
		return matchingKeys(s.hints, at)
			.filter((k) => s.hints[k]?.[option] !== undefined)
			.map((pattern) => ({ pattern, option, value: undefined }));
	}

	/**
	 * What the reader changed here against the hints, as edits to them. Not a pivot's or a
	 * group's table, which are made from the data rather than read from it.
	 */
	const viewEdits = $derived.by((): HintEdit[] => {
		if (!s.viewEdits || pivot || !groupable) return [];
		const own = available.filter((c) => c !== KEY_COLUMN && c !== VALUE_COLUMN);
		const filterOf = (c: ColumnKey) => {
			const f = filters.all.get(c);
			if (!f) return f;
			return hintFromFilter(f, columnValueKeys(rows, c)) ?? null;
		};
		return [
			...edit(
				path,
				'sort',
				sort && { by: sort.column, dir: sort.dir },
				hint?.sort
			),
			// Derived from the hint until the reader picks: as the hint has it, no edit.
			...edit(path, 'groupBy', groupBy ?? null, hint?.groupBy),
			...edit(path, 'chart', chart ?? null, hint?.chart),
			...edit(path, 'split', split ?? null, hint?.split),
			...edit(
				path,
				'measure',
				pieMeasure === GROUP_COUNT ? null : pieMeasure,
				hint?.measure
			),
			...edit(path, 'scatter', scatterOf ?? null, hint?.scatter),
			...edit(
				path,
				'pageSize',
				pageSize === defaultPageSize() ? null : pageSize,
				hint?.pageSize
			),
			// Fields pulled up from the menu, beside what the hints already add.
			...edit(
				path,
				'add',
				userProjections.some((p) => !hintedProjections.includes(p))
					? [...new Set([...(hint?.add ?? []), ...userProjections])]
					: undefined,
				hint?.add
			),
			...own.flatMap((c) => [
				...edit(
					[...path, EACH, c],
					'filter',
					filterOf(c),
					columnHints.get(c)?.filter
				),
				...edit(
					[...path, EACH, c],
					'aggregate',
					userAggregates.get(c),
					columnHints.get(c)?.aggregate
				),
				...edit(
					[...path, EACH, c],
					'scale',
					userScales.get(c),
					columnHints.get(c)?.scale
				),
				...edit(
					[...path, EACH, c],
					'dateFormat',
					userDateFormats.get(c) === 'auto' ? null : userDateFormats.get(c),
					columnHints.get(c)?.dateFormat
				),
				...edit(
					[...path, EACH, c],
					'convert',
					userConversions.get(c),
					columnHints.get(c)?.convert
				),
				...edit(
					[...path, EACH, c],
					'width',
					userWidths.get(c),
					columnHints.get(c)?.width
				),
				// Off is no hint at all: unpinned, back in its column.
				...edit(
					[...path, EACH, c],
					'pinned',
					userPins.get(c) === false ? null : userPins.get(c),
					columnHints.get(c)?.pinned === true
						? 'left'
						: columnHints.get(c)?.pinned || undefined
				),
				...edit(
					[...path, EACH, c],
					'detail',
					userDetails.get(c) === false ? null : userDetails.get(c),
					columnHints.get(c)?.detail || undefined
				),
				// Only what differs from the rare-column rule, which every host applies anyway.
				...edit(
					[...path, EACH, c],
					'hidden',
					userHidden.get(c) === rare.has(c) ? null : userHidden.get(c),
					columnHints.get(c)?.hidden
				)
			])
		];
	});
	const viewKey = {};
	$effect(() => {
		const registry = s.viewEdits;
		if (!registry) return;
		registry.set(viewKey, viewEdits);
		return () => registry.delete(viewKey);
	});
	/** The row's open column, if it is still shown and still holds something to open. */
	const openColumn = (row: Row): ColumnKey | undefined => {
		const c = expanded.get(row.key);
		return c !== undefined && columns.includes(c) && isComplex(row.cells[c], c)
			? c
			: undefined;
	};
	const anyOpen = $derived(rows.some((r) => openColumn(r) !== undefined));
	/** The column whose filter shows only duplicates, if any. */
	const dupColumn = $derived(
		[...filters.active].find(([, f]) => f.kind === 'duplicates')?.[0]
	);
	/** The sorted column's rows mix currencies, so they sort by currency, then by amount. */
	const sortedByCurrency = $derived(
		!!activeSort && mixedMoney(activeSort.column)
	);
	const sorted = $derived.by(() => {
		if (activeSort)
			return sortRows(
				filtered,
				activeSort.column,
				activeSort.dir,
				sortedByCurrency ? (r) => currencyOf(r.cells) : undefined
			);
		// Duplicates found: sorted by that column, so each value's rows sit together.
		if (dupColumn) return sortRows(filtered, dupColumn, 'asc');
		return filtered;
	});
	/** The two columns each row joins when the rows show as a graph; a hint can open it. */
	let graphEnds = $derived<[ColumnKey, ColumnKey] | undefined>(
		hint?.view === 'graph' && hint.from && hint.to
			? [hint.from, hint.to]
			: undefined
	);
	/** The rows matching the search and filters, as links between the two columns' values. */
	const graph = $derived(
		graphEnds && edgeTable(filtered, graphEnds[0], graphEnds[1], hint?.title)
	);
	/** The columns `column` would make a graph with, `from` first; amounts never pair. */
	const graphPair = (column: ColumnKey) =>
		kindOf(column) === 'measure'
			? undefined
			: (pairedColumns(
					rowsProp,
					column,
					columns.filter((c) => kindOf(c) !== 'measure')
				) as { ends: [ColumnKey, ColumnKey]; tree: boolean } | undefined);
	let histColumn = $state<ColumnKey>();
	/** Distribution of one numeric column over the rows matching the search. */
	const hist = $derived.by(() => {
		if (!histColumn || !columns.includes(histColumn)) return undefined;
		const c = histColumn;
		const values = filtered.map((r) => measureOf(r, c));
		const data = histogram(values);
		if (!data) return undefined;
		const shared = commonFields(filtered);
		const hint = columnHints.get(c);
		return {
			data,
			title: t(
				mixedMoney(c) ? 'table.distributionMixed' : 'table.distribution',
				{ column: inSentence(labelOf(c)) }
			),
			format: (n: number) => formatValue(c, n, shared, s.format, hint).text
		};
	});

	/** The rows as dots, one number column against another; the hint can open it. */
	let scatterOf = $state(untrack(() => hint?.scatter));
	// The hint arrives after the table is made (an example's hints load beside it) and changes as
	// it's edited; re-parsed but the same, it leaves the reader's choice alone.
	const scatterHint = $derived(JSON.stringify(hint?.scatter ?? null));
	$effect(() => {
		const sc = JSON.parse(scatterHint) as typeof scatterOf | null;
		untrack(() => (scatterOf = sc ?? undefined));
	});
	const numberColumns = $derived(columns.filter((_, i) => numeric[i]));
	/** The columns a scatter can colour its dots by: a handful of values each. */
	const colourColumns = $derived(
		scatterOf
			? splitCandidates(
					rows.slice(0, 2000).map((r) => r.cells),
					columns.filter((c) => c !== scatterOf!.x && c !== scatterOf!.y)
				)
			: []
	);
	const scatter = $derived.by(() => {
		const sc = scatterOf;
		if (!sc || !columns.includes(sc.x) || !columns.includes(sc.y))
			return undefined;
		const color =
			sc.color && colourColumns.includes(sc.color) ? sc.color : undefined;
		const shared = commonFields(filtered);
		const { points, series } = scatterPoints(filtered, sc.x, sc.y, {
			labelOf: (r) => summarize(r.cells, hint?.title),
			colourOf: color
				? (r) =>
						formatValue(
							color,
							r.cells[color],
							r.cells,
							s.format,
							columnHints.get(color)
						).text
				: undefined,
			other: t('chart.other')
		});
		const fmt = (c: ColumnKey) => (n: number) =>
			formatValue(c, n, shared, s.format, columnHints.get(c)).text;
		return {
			points,
			series,
			x: sc.x,
			y: sc.y,
			color,
			formatX: fmt(sc.x),
			formatY: fmt(sc.y)
		};
	});

	/** Pivot keys as a tree of their path segments; off when the key column is hidden. */
	let treeMode = $state(true);
	const treeOn = $derived(
		!!pivot && !!segments && treeMode && columns.includes(KEY_COLUMN)
	);
	const tree = $derived(
		treeOn
			? buildTree(
					sorted,
					(r) => segments?.get(String(r.key)) ?? [String(r.key)],
					differs
				)
			: undefined
	);
	/**
	 * A comparison's key column as wide as its longest key, closed sections included (in rem, at
	 * the key's monospace size, its indent and padding added): opening a section then can't
	 * reflow the table, and the columns compared share the rest equally.
	 */
	const keyColumnRem = $derived.by(() => {
		if (!pivot || !columns.includes(KEY_COLUMN)) return undefined;
		let widest = 0;
		const measure = (chars: number, indent: number) =>
			(widest = Math.max(widest, indent + chars * 0.5));
		if (tree) {
			const walk = (nodes: TreeNode[]) => {
				for (const n of nodes)
					if (n.kind === 'leaf')
						measure(n.label.join(' › ').length, 2.625 + n.depth * 1.25);
					else walk(n.children);
			};
			walk(tree);
		} else for (const r of rows) measure(String(r.key).length, 1.5);
		return widest;
	});
	/** On hover over a group's line: what each column compared says of that part of the keys. */
	function groupNote(g: TreeGroup): string | undefined {
		const at = groupSegments(g);
		return joinNotes(
			columns
				.filter(isComparedColumn)
				.map((c) => [c, hintAt(s, [...path, c, ...at])?.description])
		);
	}
	/** Groups the user flipped away from their default state. */
	const toggled = new SvelteSet<string>();
	/**
	 * Groups with something to look at start open: all of them when the result is small or
	 * searched, else the top level. Groups where nothing differs start closed.
	 */
	const openByDefault = (g: TreeGroup) =>
		!!query || (g.flagged > 0 && (sorted.length <= 200 || g.depth === 0));
	const isOpen = (g: TreeGroup) => openByDefault(g) !== toggled.has(g.id);
	const toggleGroup = (g: TreeGroup) => toggleIn(toggled, g.id);
	/** What gets paged: tree lines, or plain rows. */
	const lines = $derived<TreeNode[]>(
		tree
			? visibleNodes(tree, isOpen)
			: sorted.map((row) => ({ kind: 'leaf', row, label: [], depth: 0 }))
	);
	const groupCount = $derived(
		tree
			? visibleNodes(tree, () => true).filter((n) => n.kind === 'group').length
			: 0
	);
	/** A top-level pivot is the whole document: it takes the pane's full width and height. */
	const fill = $derived(!!pivot && depth === 0);

	const pageCount = $derived(Math.max(1, Math.ceil(lines.length / pageSize)));
	const current = $derived(Math.min(page, pageCount - 1));
	const visible = $derived(
		lines.slice(current * pageSize, (current + 1) * pageSize)
	);

	const fmtCount = countFormatter();
	const rangeText = $derived.by(() => {
		const n = lines.length;
		if (pageCount > 1) {
			const first = current * pageSize + 1;
			const last = Math.min(n, (current + 1) * pageSize);
			return t('table.range', {
				first: fmtCount(first),
				last: fmtCount(last),
				total: fmtCount(n)
			});
		}
		// The data's size, not what's open: opening a section doesn't change it.
		const rows = { count: sorted.length, n: fmtCount(sorted.length) };
		return groupCount
			? t('table.rowsInGroups', {
					...rows,
					groupCount,
					groups: fmtCount(groupCount)
				})
			: t('count.rows', rows);
	});

	let searchOpen = $state(false);
	let searchInput = $state<HTMLInputElement>();
	function closeSearch() {
		query = '';
		searchOpen = false;
		page = 0;
	}

	const headers = $derived(columns.map(labelOf));
	/** Per column, what its totals can be (see aggregatesFor), from its first filled value. */
	const kinds = $derived(
		new Map(
			available.map((c) => {
				const r = rows.slice(0, 200).find((r) => !isEmpty(r.cells[c]));
				const f =
					r
					&& formatValue(c, r.cells[c], r.cells, s.format, columnHints.get(c));
				return [c, columnKind(f?.kind)];
			})
		)
	);
	const kindOf = (c: ColumnKey): ColumnKind => kinds.get(c) ?? 'other';

	const numeric = $derived(
		columns.map((c) => {
			const f = columnHints.get(c)?.format;
			if (f) return MEASURE_KINDS.has(f);
			let nums = 0;
			let filled = 0;
			let money = 0;
			let first: Row | undefined;
			for (const r of rows.slice(0, 200)) {
				const v = r.cells[c];
				if (v === null || v === undefined) continue;
				filled++;
				if (moneyOf(v)) money++;
				else if (typeof v === 'number' || typeof v === 'bigint') {
					nums++;
					first ??= r;
				}
			}
			// Money objects (`{ amount, currencyCode }`) line up like amounts.
			if (filled && money / filled > 0.8) return true;
			if (!first || nums / filled <= 0.8) return false;
			// Epoch timestamps are numbers but read as dates, left-aligned like other dates.
			return (
				formatValue(
					c,
					first.cells[c],
					first.cells,
					s.format,
					columnHints.get(c)
				).kind !== 'date'
			);
		})
	);

	/** Per numeric column, over all rows so a cell's colour doesn't shift between pages. */
	const ranges = $derived(
		columns.map((c, i) => (numeric[i] ? numericRange(rows, c) : undefined))
	);
	/** The schema's required columns that no row holds: no cell can carry their flag. */
	const missingColumns = $derived(
		pivot ? undefined : missingColumnsTitle(s, path, columns.map(String))
	);
	/** What a column's colour runs over: its `range` hint (a schema's minimum and maximum), else its values. */
	const colourRanges = $derived(
		columns.map((c, i) => {
			const r = columnHints.get(c)?.range;
			return r && ranges[i] ? { min: r[0], max: r[1] } : ranges[i];
		})
	);
	/** A value's place in its column's colour range, held to it: data past a schema's bounds stays at an end. */
	const colourPosition = (v: unknown, i: number) => {
		const p = rangePosition(v, colourRanges[i]);
		return p === undefined ? undefined : Math.min(1, Math.max(0, p));
	};

	function toggleSort(column: ColumnKey) {
		if (activeSort?.column !== column) setSort(column);
		else setSort(activeSort.dir === 'asc' ? column : undefined, 'desc');
	}

	/** Whether any cell (in the first rows) opens a detail row. */
	const expandable = $derived(
		rows
			.slice(0, 100)
			.some((r) => columns.some((c) => isComplex(r.cells[c], c)))
	);

	const REF_COLUMN = columnKey('$ref');

	/**
	 * What a reference cell points at, when it's in this document; it opens in the row below.
	 * A reference is `{ "$ref": … }`, or the string in a `$ref` column (one beside other fields).
	 */
	function refTarget(
		v: unknown,
		column: ColumnKey
	): { name: string; value: unknown; path?: Path } | undefined {
		const ref =
			refOf(v)
			?? (column === REF_COLUMN && typeof v === 'string' ? v : undefined);
		if (ref === undefined) return undefined;
		const t = resolveRef(ref, s.root, s.ids);
		if (!t.found) return undefined;
		// A .NET id says nothing (`#3`); the object it names does.
		return {
			name: s.ids.has(ref) ? summarize(t.value) : t.label,
			value: t.value,
			path: t.path
		};
	}

	/** A diff's row whose cell changed: it has a value from before. */
	const wasIn = (row: Row, c: ColumnKey) =>
		!!previous?.get(row.key) && Object.hasOwn(previous.get(row.key)!, c);
	/** The value from before, as the column shows values; a missing one as a dash. */
	function wasText(row: Row, c: ColumnKey): string {
		const old = previous!.get(row.key)![c];
		if (old === undefined || old === null) return '—';
		return isPrimitive(old)
			? formatValue(
					c,
					old,
					previous!.get(row.key),
					s.format,
					columnHints.get(c)
				).text
			: summarize(old);
	}

	/** How much a number moved, signed, formatted as `c` formats values; none when it didn't. */
	function signed(
		c: ColumnKey | 'count',
		old: unknown,
		now: unknown,
		cells?: Record<string, unknown>
	): Delta | undefined {
		return signedChange(
			old,
			now,
			(size) =>
				formatValue(
					c,
					size,
					cells,
					s.format,
					c === 'count' ? undefined : columnHints.get(c)
				).text
		);
	}
	const deltaOf = (row: Row, c: ColumnKey) =>
		signed(c, previous?.get(row.key)?.[c], row.cells[c], row.cells);

	/** Why a column isn't in the data as such: converted, calculated, or pulled up from inside a field. */
	function derivedNote(c: ColumnKey): string | undefined {
		if (convertedFrom.has(c))
			return t('table.convertedHere', {
				source: labelOf(convertedFrom.get(c) as ColumnKey)
			});
		if (calculated?.includes(c)) return t('table.calculatedHere');
		if (!projections.includes(c)) return undefined;
		return listProjection(c) || timeProjection(c)
			? t('table.calculatedHere')
			: t('table.pulledUpHere');
	}

	/** Where a cell's value sits in the document; a column the data doesn't have lands on the row. */
	function cellPath(row: Row, c: ColumnKey): Path {
		if (c === KEY_COLUMN || c === VALUE_COLUMN) return [...path, row.key];
		return [...path, row.key, c];
	}

	/** Text too big for its column (see opensBelow): a glimpse in the cell, all of it below. */
	function longText(v: unknown, column: ColumnKey): v is string {
		return (
			typeof v === 'string'
			&& v.length >= 80
			&& opensBelow(
				formatValue(column, v, undefined, s.format, columnHints.get(column))
			)
		);
	}

	/** Cells that hold structure, or too much text, show a summary and expand into a full row below. */
	function isComplex(v: unknown, column: ColumnKey): boolean {
		if (refTarget(v, column)) return true;
		if (typeof v === 'string')
			return (
				nestedJson(v) !== undefined || !!encodedKind(v) || longText(v, column)
			);
		if (isPrimitive(v)) return false;
		// `{}` and `[]` show as they are; there is nothing to open.
		if (Object.keys(v as object).length === 0) return false;
		if (refOf(v) !== undefined) return false;
		if (isShortNumberList(v) || isSeries(v) || moneyOf(v)) return false;
		if (
			Array.isArray(v)
			&& v.length <= 5
			&& v.every((x) => typeof x === 'string' && x.length <= 24)
		)
			return false;
		return true;
	}

	/**
	 * Every row's cell of a column of objects or lists, opened at once or, when all are open,
	 * closed. Undefined for a column with nothing to open, and in a comparison, where a row
	 * opens whole.
	 */
	function expandAll(column: ColumnKey) {
		if (pivot) return undefined;
		const openable = rows.filter((r) => isComplex(r.cells[column], column));
		if (!openable.length) return undefined;
		const all = openable.every((r) => expanded.get(r.key) === column);
		return {
			all,
			toggle: () => {
				for (const r of openable)
					if (all) expanded.delete(r.key);
					else expanded.set(r.key, column);
			}
		};
	}

	/** Opens the cell, or closes it when open; other rows stay as they are. */
	function toggle(row: Row, column: ColumnKey) {
		const open = expanded.get(row.key);
		if (open !== undefined && (pivot || open === column))
			expanded.delete(row.key);
		else expanded.set(row.key, column);
	}

	/** The key a cell's value formats by: a pivot's row key names the field there. */
	function primitiveKey(row: Row, c: ColumnKey): string | undefined {
		if (c === NOTE_COLUMN) return undefined;
		if (pivot && c !== KEY_COLUMN) return String(row.key);
		return c === VALUE_COLUMN ? undefined : c;
	}

	const layoutWidth = $derived.by(() => {
		// A detail row is laid out at the full width: a table that can open one takes it from
		// the start, so opening doesn't make it jump.
		if (fill || expandable || anyOpen || maximized) return 'w-full';
		return small ? 'w-fit' : 'w-fit min-w-[min(100%,20rem)]';
	});

	/** CSV of the given rows; by default every row matching the search, in the current sort. */
	const csvText = (of: Row[] = sorted) => toCsv(columns, headers, of);

	function downloadCsv(of: Row[] = sorted) {
		// The byte-order mark makes Excel read UTF-8 instead of guessing a legacy code page.
		downloadText('table.csv', `\uFEFF${csvText(of)}`, 'text/csv;charset=utf-8');
	}

	const pins = new PinOffsets(() => {
		void columns;
		void sel.on;
		return pinnedCount + pinnedRightCount > 0;
	});
	const pin = (k: ColumnKey) => pins.left(k);
	const pinRight = (k: ColumnKey) => pins.right(k);
	const lastPinned = $derived(
		pinnedCount ? columns[pinnedCount - 1] : undefined
	);
	const firstPinnedRight = $derived(
		pinnedRightCount
			? columns[columns.length - details.length - pinnedRightCount]
			: undefined
	);

	/** A column's width in px: dragged to, else as the hints set it; unset sizes to the content. */
	const sizedWidth = (c: ColumnKey) =>
		userWidths.has(c)
			? (userWidths.get(c) ?? undefined)
			: columnHints.get(c)?.width;
	const widthOf = (c: ColumnKey) => {
		const w = sizedWidth(c);
		return w === undefined ? undefined : `${w}px`;
	};
	/** The column whose edge is being dragged. */
	let resizing = $state<ColumnKey>();
	/** The column follows the pointer from the width it had when the drag began. */
	function startResize(e: PointerEvent, c: ColumnKey) {
		if (e.button !== 0) return;
		e.preventDefault();
		const handle = e.currentTarget as HTMLElement;
		const from = handle.parentElement!.getBoundingClientRect().width;
		const x0 = e.clientX;
		// A column pinned right has its handle on its left side: dragging left widens it.
		const dir = pinSide(c) === 'right' ? -1 : 1;
		const move = (m: PointerEvent) =>
			userWidths.set(
				c,
				Math.max(MIN_COLUMN_WIDTH, Math.round(from + dir * (m.clientX - x0)))
			);
		const end = () => {
			resizing = undefined;
			handle.removeEventListener('pointermove', move);
			handle.removeEventListener('pointerup', end);
			handle.removeEventListener('pointercancel', end);
		};
		handle.setPointerCapture(e.pointerId);
		handle.addEventListener('pointermove', move);
		handle.addEventListener('pointerup', end);
		handle.addEventListener('pointercancel', end);
		resizing = c;
	}

	// A wide table renders the pinned columns and those near the view; spacers stand in for the
	// rest, so the scrollbar and the scroll position behave as if every column were there.
	const windowing = new WindowedColumns();
	/** Estimated widths by column, for columns not yet measured; only spacers use them. */
	// A cache, not state: nothing should re-run when it fills.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const estimated = new Map<string, number>();
	/** A column's width: as sized by the user, else as measured once rendered, estimated before. */
	function columnWidth(i: number): number {
		const c = columns[i];
		const measured = sizedWidth(c) ?? windowing.widths.get(c);
		if (measured !== undefined) return measured;
		let w = estimated.get(c);
		if (w === undefined) {
			const sample = untrack(() => rows.slice(0, 50)).map((r) => r.cells[c]);
			estimated.set(c, (w = estimateWidth(headers[i], sample)));
		}
		return w;
	}

	let lastStrip: Strip | undefined;
	/**
	 * The columns rows render, in one derived value. Column names, not objects, and no block per
	 * cell to tell a spacer from a column; and one value rather than a chain of them: a re-render
	 * that writes state walks everything derived from it, path by path, and a chain off `columns`
	 * made that walk take a second in nested tables. The same object comes back while the window
	 * stays put, so a scrolled frame doesn't make every row check its cells.
	 */
	const strip = $derived.by((): Strip => {
		// Detail columns come last in `columns` and render on a line of their own.
		const cells = columns.slice(0, columns.length - details.length);
		const lead = cells.slice(0, pinnedCount);
		const trailStart = cells.length - pinnedRightCount;
		const trail = cells.slice(trailStart);
		let next: Strip;
		if (cells.length <= WINDOW_FROM)
			next = {
				windowed: false,
				lead,
				shown: cells.slice(pinnedCount, trailStart),
				start: pinnedCount,
				trail,
				trailStart,
				before: 0,
				after: 0
			};
		else {
			let leadWidth = 0;
			for (let i = 0; i < pinnedCount; i++) leadWidth += columnWidth(i);
			const rest = cells
				.slice(pinnedCount, trailStart)
				.map((_, j) => columnWidth(pinnedCount + j));
			const view = boxWidth || 1600;
			const w = columnWindow(rest, windowing.scrollLeft, view, leadWidth, view);
			next = {
				windowed: true,
				lead,
				shown: cells.slice(pinnedCount + w.start, pinnedCount + w.end),
				start: pinnedCount + w.start,
				trail,
				trailStart,
				before: w.before,
				after: w.after
			};
		}
		const l = lastStrip;
		const same =
			l
			&& l.windowed === next.windowed
			&& l.start === next.start
			&& l.before === next.before
			&& l.after === next.after
			&& l.lead.length === next.lead.length
			&& l.lead.every((c, i) => c === next.lead[i])
			&& l.shown.length === next.shown.length
			&& l.shown.every((c, i) => c === next.shown[i])
			&& l.trail.length === next.trail.length
			&& l.trail.every((c, i) => c === next.trail[i]);
		return (lastStrip = same ? l : next);
	});
	$effect(() => {
		if (!strip.windowed) return;
		void boxWidth;
		untrack(() => windowing.measure(pins.headRow));
	});
	/** A wide table keeps its measured widths: columns out of view render as spacers. */
	const fixedWidths = $derived(keyColumnRem !== undefined && !strip.windowed);
	/**
	 * A comparison no narrower than 10rem per column compared: on a phone the table scrolls
	 * sideways, rows and all, rather than squeezing each language to a word.
	 */
	const fixedMinRem = $derived(
		(sel.on ? 2.25 : 0)
			+ (showIndex ? 4 : 0)
			+ [...strip.lead, ...strip.shown, ...strip.trail].reduce(
				(sum, c) =>
					sum
					+ (c === KEY_COLUMN
						? Math.min(keyColumnRem ?? 0, ((boxWidth || 1600) * 0.4) / 16)
						: 10),
				0
			)
	);
	/** Cells in a row: what a full-width cell spans. */
	const span = $derived(
		strip.lead.length
			+ strip.shown.length
			+ strip.trail.length
			+ (strip.before > 0 ? 1 : 0)
			+ (strip.after > 0 ? 1 : 0)
			+ (showIndex ? 1 : 0)
			+ (sel.on ? 1 : 0)
	);
	/**
	 * A heading keeps the width it was sized to: as a width alone, the table squeezed it to fit
	 * the box. In a wide table, a rendered heading also keeps the width it was measured at.
	 */
	const minWidth = (c: ColumnKey) => {
		const w =
			sizedWidth(c) ?? (strip.windowed ? windowing.widths.get(c) : undefined);
		return w === undefined ? undefined : `${w}px`;
	};

	/** Rows in screen order over all pages; in a pivot tree, the visible leaves. */
	const navRows = $derived(
		lines.flatMap((l) => (l.kind === 'leaf' ? [l.row] : []))
	);
	/** "{selected} of {total} selected" around the bold count: the text before it and after. */
	const selectedText = $derived(
		t('table.selectedOf', {
			selected: '\u0001',
			total: fmtCount(navRows.length)
		}).split('\u0001')
	);
	const lineIndex = $derived(
		new Map(
			lines.flatMap((l, i) => (l.kind === 'leaf' ? [[l.row.key, i]] : []))
		)
	);

	// A path to reveal through one of these rows: page to it, and open the cell it goes into.
	$effect(() => {
		const rest = revealBelow(s.reveal, path);
		if (!rest?.length || pivot) return;
		untrack(() => {
			const row = rows.find((r) => String(r.key) === String(rest[0]));
			const line = row && lineIndex.get(row.key);
			if (!row || line === undefined) return;
			page = Math.floor(line / pageSize);
			const c = columns.find((c) => String(c) === String(rest[1]));
			if (c !== undefined && rest.length > 2 && isComplex(row.cells[c], c))
				expanded.set(row.key, c);
		});
	});

	/** Selection keys first (see RowSelection.handleKey), then the table's own. */
	function onBoxKey(e: KeyboardEvent) {
		if (!sel.on || (e.target as Element).closest('input, select, textarea'))
			return;
		if (sel.handleKey(e)) {
			e.preventDefault();
			return;
		}
		// On a focused button inside a cell, Enter presses the button.
		const onControl = e.target !== box;
		const row = sel.activeRow;
		switch (e.key) {
			case 'Enter': {
				if (onControl || !row) return;
				const c = columns.find((c) => isComplex(row.cells[c], c));
				if (c) toggle(row, c);
				break;
			}
			case 'c': {
				if (!(e.ctrlKey || e.metaKey)) return;
				// Text picked out with the mouse copies as usual.
				if (getSelection()?.toString()) return;
				const of = sel.rows.length ? sel.rows : [row].filter((r) => !!r);
				if (!of.length) return;
				void copyText(toTsv(columns, headers, of), box);
				break;
			}
			case 'f':
				if (e.ctrlKey || e.metaKey || e.altKey) return;
				searchOpen = true;
				// Already open (with a query kept): back into it.
				void tick().then(() => searchInput?.focus());
				break;
			default:
				if (/^[1-9]$/.test(e.key) && !(e.ctrlKey || e.metaKey || e.altKey)) {
					const c = columns[Number(e.key) - 1];
					if (!c) return;
					void headerMenu(c);
					break;
				}
				return;
		}
		e.preventDefault();
	}

	/** Back to the rows after a popup or the search closes, so the keys keep working. */
	function refocus() {
		if (sel.on) sel.focus();
	}

	/** The filter popup under the button or chip that opens it. */
	function openFilterUnder(e: MouseEvent, column: ColumnKey) {
		const r = (e.currentTarget as Element).getBoundingClientRect();
		filters.open(column, r.left, r.bottom + 4);
	}

	function removeFilter(column: ColumnKey) {
		filters.set(column, undefined);
		page = 0;
	}

	/** The column's menu, opened under its heading as a right-click there would. */
	async function headerMenu(column: ColumnKey) {
		const find = () =>
			box?.querySelector(`th[data-key="${CSS.escape(column)}"]`);
		let th = find();
		// Outside a wide table's window: scroll to where it starts, let it render, then open.
		if (!th && strip.windowed && box) {
			const i = columns.indexOf(column);
			let x = 0;
			for (let j = pinnedCount; j < i; j++) x += columnWidth(j);
			box.scrollLeft = x;
			windowing.scrollLeft = box.scrollLeft;
			await tick();
			th = find();
		}
		if (!th) return;
		th.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		const r = th.getBoundingClientRect();
		menu = { x: r.left, y: r.bottom, column };
	}
</script>

{#snippet pager()}
	<Pager
		{current}
		{pageCount}
		{rangeText}
		lineCount={lines.length}
		{pageSizes}
		bind:pageSize
		selecting={sel.on}
		canJump={navRows.length > 0}
		onpage={toPage}
		onjump={(key) => {
			sel.jump(key);
			sel.focus();
		}}
	/>
{/snippet}

<svelte:window
	onkeydown={(e) => {
		// Escape restores, unless a menu or the search is taking it.
		if (e.key !== 'Escape' || !maximized || menu || filters.popup) return;
		if ((e.target as Element).closest?.('input, select, textarea')) return;
		setMaximized(false);
	}}
/>

<div
	class="au-table-block flex min-w-0 flex-col gap-2"
	use:maximize={maximized}
>
	{#if activeGroup}
		<GroupedTable
			group={activeGroup}
			{rows}
			{filtered}
			{columns}
			{aggregateOf}
			{aggLabel}
			{labelOf}
			{isDateColumn}
			hintOf={(c) => columnHints.get(c)}
			{mixedMoney}
			overrides={groupOverrides}
			pageSize={hint?.pageSize}
			{path}
			{depth}
			{nested}
			bind:dateBucket
			bind:chart
			bind:split
			bind:measure={pieMeasure}
			onungroup={() => (groupBy = undefined)}
			ongroup={groupOn}
		>
			<MaximizeButton
				{maximized}
				onclick={() => setMaximized(!maximized)}
			/>
			<!-- What's filtered out before grouping is in no group: said here, where it can be undone. -->
			<FilterChips
				filters={filters.shown}
				{labelOf}
				describe={(c, f) => filters.describe(c, f)}
				onopen={openFilterUnder}
				onremove={removeFilter}
			/>
		</GroupedTable>
	{:else}
		{#if hist}
			<HistogramChart
				data={hist.data}
				title={hist.title}
				format={hist.format}
				onclose={() => (histColumn = undefined)}
			/>
		{/if}
		{#if scatter && scatterOf}
			<ScatterChart
				points={scatter.points}
				series={scatter.series}
				title={t('chart.scatterTitle', {
					x: labelOf(scatter.x),
					y: inSentence(labelOf(scatter.y))
				})}
				xLabel={labelOf(scatter.x)}
				yLabel={labelOf(scatter.y)}
				formatX={scatter.formatX}
				formatY={scatter.formatY}
				yOptions={numberColumns
					.filter((c) => c !== scatter.x)
					.map((c) => ({ key: c, label: labelOf(c) }))}
				bind:y={
					() => scatter.y,
					(v) => (scatterOf = { ...scatterOf!, y: v as ColumnKey })
				}
				colorOptions={colourColumns.map((c) => ({ key: c, label: labelOf(c) }))}
				bind:color={
					() => scatter.color,
					(v) =>
						(scatterOf = { ...scatterOf!, color: v as ColumnKey | undefined })
				}
				onclose={() => (scatterOf = undefined)}
			/>
		{/if}
		{#if graph && graphEnds}
			<GraphView
				{graph}
				title={graphTitle(graphEnds, !!graph.tree)}
				onclose={() => (graphEnds = undefined)}
			/>
		{/if}
		<!-- Sized to content up to the pane width: a full-width table strands narrow columns at the far
		     edge. Tiny tables stretch to the block's minimum so the toolbar lines up with them. -->
		<div class="flex max-w-full flex-col gap-2 {layoutWidth}">
			<!-- Every row of a small table is visible, so search and paging would be noise.
			     CSV export lives in the right-click menu for all tables. -->
			{#if toolbar}
				<!-- contain: inline-size keeps the toolbar from widening the block; the table alone sets the width. -->
				<div
					class="au-table-toolbar flex min-h-7 flex-wrap items-center gap-2 contain-[inline-size]"
				>
					{#if searchOpen}
						<div
							class="flex max-w-80 min-w-0 flex-1 items-center gap-1 rounded-md border border-accent-solid bg-surface pl-2"
						>
							<IconSearch
								class="size-3.5 shrink-0 text-muted"
								aria-hidden="true"
							/>
							<!-- svelte-ignore a11y_autofocus -->
							<input
								type="search"
								bind:this={searchInput}
								placeholder={t('table.searchPlaceholder', {
									count: rows.length,
									n: fmtCount(rows.length)
								})}
								bind:value={query}
								oninput={() => (page = 0)}
								onkeydown={(e) => {
									if (e.key === 'Escape') {
										closeSearch();
										refocus();
									} else if (e.key === 'Enter' || e.key === 'ArrowDown') {
										// Off to the matching rows, the search kept.
										e.preventDefault();
										refocus();
									}
								}}
								onblur={() => !query && closeSearch()}
								autofocus
								class="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none [&::-webkit-search-cancel-button]:hidden"
							/>
							<button
								class="px-2 text-muted hover:text-ink-soft"
								onmousedown={(e) => e.preventDefault()}
								onclick={closeSearch}
								aria-label={t('table.closeSearch')}
							>
								<IconX
									class="size-3.5"
									aria-hidden="true"
								/>
							</button>
						</div>
						<span
							class="shrink-0 text-xs text-muted tabular-nums"
							aria-live="polite"
							aria-busy={searched.progress !== undefined}
						>
							{searched.progress === undefined
								? t('table.searchMatches', {
										matched: fmtCount(sorted.length),
										total: fmtCount(rows.length)
									})
								: t('table.searchingMatches', {
										matched: fmtCount(sorted.length),
										total: fmtCount(rows.length),
										percent: Math.floor(searched.progress * 100) / 100
									})}
						</span>
					{:else}
						<button
							class={ICON_BUTTON}
							onclick={() => (searchOpen = true)}
							aria-label={t('table.searchRows')}
							title={t('table.searchRows')}
						>
							<IconSearch
								class="size-3.5 shrink-0 text-muted"
								aria-hidden="true"
							/>
						</button>
						<button
							class="{ICON_BUTTON} {sel.on
								? 'border-accent-line bg-accent-soft text-accent'
								: ''}"
							aria-pressed={sel.on}
							onclick={() => sel.setOn(!sel.on)}
							aria-label={t('table.selectRows')}
							title={t('table.selectRowsTitle')}
						>
							<IconListChecks
								class="size-3.5"
								aria-hidden="true"
							/>
						</button>
						<!-- One column (a list of values) has nothing to choose between. -->
						{#if available.length > 1}
							<button
								class={ICON_BUTTON}
								onclick={(e) => {
									const r = e.currentTarget.getBoundingClientRect();
									menu = { x: r.left, y: r.bottom + 4, columns: true };
								}}
								aria-label={t('table.chooseColumns')}
								title={hiddenCount
									? t('table.chooseColumnsHidden', {
											n: fmtCount(hiddenCount)
										})
									: t('table.chooseColumns')}
							>
								<IconColumns
									class="size-3.5"
									aria-hidden="true"
								/>
								{#if hiddenCount}
									<span class="ml-1 text-xs tabular-nums">{hiddenCount}</span>
								{/if}
							</button>
						{/if}
						<MaximizeButton
							{maximized}
							onclick={() => setMaximized(!maximized)}
						/>
					{/if}
					{#if !searchOpen}{@render pager()}{/if}
					{#if pivot}
						<button
							class="{BUTTON} shrink-0 {differencesOnly
								? 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200'
								: ''}"
							aria-pressed={differencesOnly}
							disabled={diffCount === 0 && !differencesOnly}
							onclick={() => {
								differencesOnly = !differencesOnly;
								page = 0;
							}}
						>
							{diffToggleLabel}
						</button>
					{/if}
					{#if pivot && segments && columns.includes(KEY_COLUMN)}
						<button
							class="{BUTTON} shrink-0"
							onclick={() => {
								treeMode = !treeMode;
								page = 0;
							}}
							title={treeMode ? t('table.flatTitle') : t('table.treeModeTitle')}
						>
							{treeMode ? t('table.flat') : t('table.tree')}
						</button>
					{/if}
					<FilterChips
						filters={filters.shown}
						{labelOf}
						describe={(c, f) => filters.describe(c, f)}
						onopen={openFilterUnder}
						onremove={removeFilter}
					/>
				</div>
			{/if}
			{@render belowToolbar?.()}

			{#if sel.on}
				<div
					class="au-selection flex flex-wrap items-center gap-2 text-xs text-muted"
				>
					<span class="tabular-nums">
						{selectedText[0]}
						<strong class="font-semibold text-ink-soft">
							{fmtCount(sel.rows.length)}
						</strong>
						{selectedText[1]}
					</span>
					<button
						class={BUTTON}
						disabled={!sel.rows.length}
						onclick={() => copyText(csvText(sel.rows), box)}
					>
						{t('table.copyCsv')}
					</button>
					<button
						class={BUTTON}
						disabled={!sel.rows.length}
						onclick={() => downloadCsv(sel.rows)}
					>
						{t('table.downloadCsv')}
					</button>
					<button
						class={BUTTON}
						disabled={!sel.selected.size}
						onclick={() => sel.selected.clear()}
					>
						{t('table.clearSelection')}
					</button>
					<button
						class={BUTTON}
						onclick={() => sel.setOn(false)}
					>
						{t('table.doneSelecting')}
					</button>
					<span class="text-muted max-sm:hidden">
						{t('table.selectionKeys')}
					</span>
				</div>
			{/if}
			<!-- Scrolls both ways so the header and totals can stick: a sticky cell only sticks
			     inside its nearest scrolling box, and horizontal overflow already makes this one.
			     Focusable while selecting, so the arrow keys reach it. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				bind:this={box}
				class="au-table-box scroll-box w-full max-w-full rounded-lg border border-line outline-none focus-visible:ring-2 focus-visible:ring-accent-solid/50"
				class:nested
				class:fill
				class:maximized
				bind:clientWidth={boxWidth}
				onscroll={strip.windowed ? windowing.onscroll : undefined}
				tabindex={sel.on ? 0 : undefined}
				onkeydown={onBoxKey}
				role={sel.on ? 'grid' : undefined}
				aria-multiselectable={sel.on || undefined}
			>
				<table
					class="au-table w-full border-collapse text-sm"
					class:au-fixed={fixedWidths}
					style:min-width={fixedWidths ? `${fixedMinRem}rem` : undefined}
				>
					{#if fixedWidths}
						<!-- A comparison's widths: the key's from every key, at most 40% (a column ignores
						     a percentage inside min()), the rest shared equally. -->
						<colgroup>
							{#if sel.on}<col style:width="2.25rem" />{/if}
							{#if showIndex}<col style:width="4rem" />{/if}
							{#each [...strip.lead, ...strip.shown, ...strip.trail] as c (c)}
								<col
									style:width={c === KEY_COLUMN
										? `${Math.min(keyColumnRem!, ((boxWidth || 1600) * 0.4) / 16)}rem`
										: undefined}
								/>
							{/each}
						</colgroup>
					{/if}
					<thead class="bg-subtle">
						<tr bind:this={pins.headRow}>
							<!-- The checkbox column exists only while selecting; the toolbar and the
							     right-click menu turn it on. -->
							{#if sel.on}
								{@const all =
									navRows.length > 0 && sel.rows.length === navRows.length}
								<th
									class="au-select w-0 py-2 pr-0 pl-2.5"
									data-pin={pinnedCount ? PIN_SELECT : undefined}
									class:pinned={!!pin(PIN_SELECT)}
									style:left={pin(PIN_SELECT)}
								>
									<input
										type="checkbox"
										aria-label={t('table.selectAllRows')}
										checked={all}
										indeterminate={!all && sel.rows.length > 0}
										onchange={() => {
											if (all) sel.selected.clear();
											else sel.selectAll();
										}}
										class="accent-accent-solid"
									/>
								</th>
							{/if}
							{#if showIndex}
								<th
									class="px-3 py-2 text-right font-medium text-muted"
									data-pin={pinnedCount ? PIN_INDEX : undefined}
									class:pinned={!!pin(PIN_INDEX)}
									style:left={pin(PIN_INDEX)}
								>
									#
								</th>
							{/if}
							{#snippet headCell(c: ColumnKey, i: number)}
								<th
									data-key={c}
									data-pin={pinSide(c) === 'left' ? c : undefined}
									data-pin-right={pinSide(c) === 'right' ? c : undefined}
									class:pinned={!!(pin(c) || pinRight(c))}
									class:pin-edge={c === lastPinned}
									class:pin-edge-right={c === firstPinnedRight}
									style:left={pin(c)}
									style:right={pinRight(c)}
									style:min-width={minWidth(c)}
									style:width={widthOf(c)}
									class:au-sized={!!widthOf(c)}
									oncontextmenu={(e) => columnMenu(e, c)}
									class="au-th"
									class:au-th-num={numeric[i]}
									aria-sort={activeSort?.column === c
										? ARIA_SORT[activeSort.dir]
										: undefined}
								>
									<!-- One flex row, so the funnel centres on the heading instead of its baseline. -->
									<span class="inline-flex items-center">
										<!-- Required columns no row holds have no cells: the header names them. -->
										{#if missingColumns && c === columns[0]}
											<span
												class="au-invalid au-missing-columns"
												role="img"
												title={missingColumns}
												aria-label={missingColumns}
											></span>
										{/if}
										<button
											class="au-th-sort"
											onclick={() => toggleSort(c)}
											title={[
												columnHints.get(c)?.description,
												keyTooltip(c, headers[i]),
												derivedNote(c)
											]
												.filter(Boolean)
												.join('\n') || undefined}
										>
											{#if projections.includes(c) || convertedFrom.has(c) || calculated?.includes(c)}
												<!-- Not in the data as such: pulled up from inside a field, calculated, or converted. -->
												{@const Mark =
													convertedFrom.has(c)
													|| calculated?.includes(c)
													|| listProjection(c)
													|| timeProjection(c)
														? IconCalculator
														: IconCornerDownRight}
												<Mark
													class="au-derived size-3.5 shrink-0 text-violet-600 dark:text-violet-400"
													aria-label={Mark === IconCalculator
														? t('table.calculated')
														: t('table.fromNestedField')}
												/>
											{/if}
											{headers[i]}
											{#if activeSort?.column === c}
												{@const Arrow =
													activeSort.dir === 'asc'
														? IconChevronUp
														: IconChevronDown}
												<Arrow
													class="size-3.5 text-accent"
													aria-hidden="true"
												/>
												{#if sortedByCurrency}
													<span
														class="au-sorted-by-currency"
														role="img"
														title={t('table.sortedByCurrency')}
														aria-label={t('table.sortedByCurrency')}
													>
														<IconTriangleAlert
															class="size-3.5 text-amber-600 dark:text-amber-400"
															aria-hidden="true"
														/>
													</span>
												{/if}
											{:else}
												<!-- Unsorted: both arrows, faint, so every header reads as sortable. -->
												<SpriteIcon
													name="chevrons-up-down"
													class="au-th-sort-icon"
												/>
											{/if}
										</button>
										<!-- A funnel: faint until the header is hovered, blue while it filters. -->
										<button
											class="au-th-filter"
											class:au-th-filter-on={filters.shown.has(c)}
											title={filters.shown.has(c)
												? t('table.filteredBy', {
														filter: filters.describe(c, filters.shown.get(c)!)
													})
												: t('filter.title', { column: headers[i] })}
											aria-label={t('filter.title', {
												column: headers[i]
											})}
											onclick={(e) => openFilterUnder(e, c)}
										>
											<SpriteIcon
												name="funnel"
												class="size-3"
											/>
										</button>
									</span>
									<!-- Drag to size the column; a double-click sizes it to its content again. -->
									<span
										class="au-resize"
										class:au-resize-start={pinSide(c) === 'right'}
										class:au-resizing={resizing === c}
										aria-hidden="true"
										title={t('table.resizeTitle')}
										onpointerdown={(e) => startResize(e, c)}
										ondblclick={() => userWidths.set(c, null)}
									></span>
								</th>
							{/snippet}
							{#each strip.lead as c, i (c)}
								{@render headCell(c, i)}
							{/each}
							{#if strip.before > 0}
								<th
									class="au-gap p-0"
									aria-hidden="true"
									style:min-width="{strip.before}px"
								></th>
							{/if}
							{#each strip.shown as c, j (c)}
								{@render headCell(c, strip.start + j)}
							{/each}
							{#if strip.after > 0}
								<th
									class="au-gap p-0"
									aria-hidden="true"
									style:min-width="{strip.after}px"
								></th>
							{/if}
							{#each strip.trail as c, j (c)}
								{@render headCell(c, strip.trailStart + j)}
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each visible as line (line.kind === 'group' ? `\u0001${line.id}` : line.row.key)}
							{#if line.kind === 'group'}
								{@const open = isOpen(line)}
								<tr
									class="au-group"
									class:au-differs={line.flagged > 0}
								>
									<td
										colspan={span}
										class="border-b border-line-faint bg-subtle/50 py-1 pr-3"
										style:padding-left="{0.75 + line.depth * 1.25}rem"
									>
										<!-- Sticks at its indent, so scrolling sideways keeps the section named. -->
										<button
											class="group/g sticky inline-flex items-baseline gap-1.5 text-left"
											style:left="{0.75 + line.depth * 1.25}rem"
											aria-expanded={open}
											onclick={() => toggleGroup(line)}
										>
											<span
												class="inline-block w-3 text-muted group-hover/g:text-ink-soft"
											>
												<IconChevronRight
													class="size-3 transition-transform {open
														? 'rotate-90'
														: ''}"
													aria-hidden="true"
												/>
											</span>
											<span
												class="font-mono text-[0.92em] wrap-anywhere {line.flagged
													? 'text-ink-soft'
													: 'text-muted'}"
												title={groupNote(line)}
											>
												{line.label.join(' › ')}
											</span>
											<span
												class="text-xs whitespace-nowrap text-muted tabular-nums"
											>
												{t('table.groupKeys', {
													count: line.size,
													n: fmtCount(line.size)
												})}
											</span>
											{#if line.flagged}
												{@const flagged = { n: fmtCount(line.flagged) }}
												<span
													class="rounded bg-amber-100 px-1.5 text-xs whitespace-nowrap text-amber-800 tabular-nums dark:bg-amber-950 dark:text-amber-300"
												>
													{pivot === 'missing'
														? t('table.groupMissing', flagged)
														: t('table.groupDiffer', flagged)}
												</span>
											{/if}
										</button>
									</td>
								</tr>
							{:else}
								{@render dataRow(line)}
							{/if}
						{:else}
							<tr>
								<td
									colspan={span}
									class="px-3 py-6 text-center text-muted"
								>
									{t('table.noMatches')}
								</td>
							</tr>
						{/each}
					</tbody>
					{#if totals}
						<TotalsRow
							{strip}
							{totals}
							{numeric}
							selecting={sel.on}
							{showIndex}
							{pin}
							{pinRight}
							{lastPinned}
							{firstPinnedRight}
							{aggLabel}
							oncontextmenu={columnMenu}
						/>
					{/if}
				</table>
			</div>

			{#if pageCount > 1}<div class="contain-[inline-size]">
					{@render pager()}
				</div>{/if}
		</div>
	{/if}

	<!-- Inside the block, so they move with it when it's maximized and open above the overlay. -->
	{#if menu}
		<ContextMenu
			x={menu.x}
			y={menu.y}
			items={menuItems}
			onclose={() => {
				menu = undefined;
				refocus();
			}}
		/>
	{/if}

	{#if filters.popup && filters.choices}
		{@const c = filters.popup.column}
		<FilterMenu
			x={filters.popup.x}
			y={filters.popup.y}
			label={labelOf(c)}
			kind={filters.choices.kind}
			values={filters.choices.values}
			range={filters.choices.range}
			days={filters.choices.days}
			unique={filters.choices.unique}
			format={(v) =>
				isPrimitive(v.sample)
					? formatValue(c, v.sample, undefined, s.format, columnHints.get(c))
							.text
					: v.key}
			current={filters.active.get(c)}
			onchange={(f) => {
				filters.set(c, f);
				page = 0;
			}}
			onclose={() => {
				filters.close();
				refocus();
			}}
		/>
	{/if}
</div>

{#snippet dataRow(line: TreeNode & { kind: 'leaf' })}
	{@const row = line.row}
	{@const detailed = details.filter((c) => !isEmpty(row.cells[c]))}
	<tr
		class="au-row hover:bg-subtle"
		class:au-has-detail={detailed.length > 0}
		class:au-differs={diffs && differs(row)}
		class:au-selected={sel.on && sel.selected.has(row.key)}
		class:au-active={sel.on && sel.active === row.key}
		data-row={row.key}
		aria-selected={sel.on ? sel.selected.has(row.key) : undefined}
		onclick={(e) => sel.clickRow(e, row)}
	>
		{#if sel.on}
			<td
				class="au-select w-0 border-b border-line-faint py-1.5 pr-0 pl-2.5 align-top"
				class:pinned={!!pin(PIN_SELECT)}
				style:left={pin(PIN_SELECT)}
			>
				<input
					type="checkbox"
					aria-label={t('table.selectRow')}
					tabindex="-1"
					checked={sel.selected.has(row.key)}
					onclick={(e) => sel.clickCheckbox(e, row)}
					class="accent-accent-solid"
				/>
			</td>
		{/if}
		{#if showIndex}
			<td
				class="border-b border-line-faint px-3 py-1.5 text-right font-mono text-xs text-muted tabular-nums"
				class:pinned={!!pin(PIN_INDEX)}
				style:left={pin(PIN_INDEX)}
			>
				{row.key}
			</td>
		{/if}
		<!-- One cell; the loops below render the pinned columns and the window's, without a block
		     per cell to tell a column from a spacer (thousands of them, in nested tables). -->
		{#snippet dataCell(c: ColumnKey, i: number)}
			{@const v = row.cells[c]}
			{@const pos = colourPosition(v, i)}
			{@const invalid = pivot ? undefined : invalidTitle(s, cellPath(row, c))}
			<!-- --value / --t (0 = column min, 1 = max) let custom CSS colour-code numbers. -->
			<td
				data-key={c}
				data-path={pivot ? undefined : pathAttr(s, cellPath(row, c))}
				title={[
					c === KEY_COLUMN && row.cells[NOTE_COLUMN] !== undefined
						? String(row.cells[NOTE_COLUMN])
						: undefined,
					invalid
				]
					.filter(Boolean)
					.join('\n') || undefined}
				class:au-invalid={!!invalid}
				oncontextmenu={(e) => columnMenu(e, c, v ?? null, row.cells)}
				style:--value={pos === undefined ? undefined : String(v)}
				style:--t={pos === undefined ? undefined : pos.toFixed(4)}
				style:--scale-bg={cellScale(c, v, pos, colourRanges[i])}
				class:au-scaled={!!scaleOf(c) && pos !== undefined}
				style:padding-left={treeOn && c === KEY_COLUMN
					? `${0.75 + line.depth * 1.25 + 1.125}rem`
					: undefined}
				class:au-diff={(pivot !== 'missing' && diffs?.get(row.key)?.has(c))
					|| wasIn(row, c)}
				class:pinned={!!(pin(c) || pinRight(c))}
				class:pin-edge={c === lastPinned}
				class:pin-edge-right={c === firstPinnedRight}
				style:left={pin(c)}
				style:right={pinRight(c)}
				class="au-td {cellLayout(numeric[i], v)}"
				class:au-sized={!!widthOf(c)}
			>
				{#if wasIn(row, c)}
					<!-- What the cell held before, struck through, ahead of what it holds now. -->
					<span
						class="au-was mr-1.5 text-muted line-through decoration-red-400/70"
						title={t('table.before')}
					>
						{wasText(row, c)}
					</span>
				{/if}
				{#if treeOn && c === KEY_COLUMN}
					<!-- The group lines above carry the rest of the path. -->
					<span
						class="font-mono text-[0.92em] wrap-anywhere"
						title={String(row.key)}
					>
						{line.label.length ? line.label.join(' › ') : t('table.rootValue')}
					</span>
				{:else if v === undefined && pivot && isComparedColumn(c)}
					<span
						class="au-missing rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300"
					>
						{t('table.missingCell')}
					</span>
				{:else if v === undefined}
					<!-- The row has no such field: a faint dot, unlike null, [] and {} which it does have. -->
					<span class="text-faint">·</span>
				{:else if typeof v === 'object' && v !== null && Object.keys(v).length === 0}
					<EmptyValue list={Array.isArray(v)} />
				{:else if isSeries(v)}
					<!-- A series reads as its shape and where it ended; every value on hover. -->
					<Sparkline
						values={v}
						format={(n) =>
							formatValue(c, n, row.cells, s.format, columnHints.get(c)).text}
					/>
				{:else if refTarget(v, c)}
					{@const open =
						expanded.has(row.key) && (!!pivot || expanded.get(row.key) === c)}
					<!-- A reference reads as a link to what it names, and opens it in the row below. -->
					<button
						class="au-expand au-ref"
						aria-expanded={open}
						title={t(open ? 'table.refCloseTitle' : 'table.refOpenTitle', {
							ref: refOf(v) ?? (typeof v === 'string' ? v : '')
						})}
						onclick={() => toggle(row, c)}
					>
						<SpriteIcon
							name="chevron-right"
							class="au-expand-chevron"
						/>
						{refTarget(v, c)!.name}
					</button>
				{:else if longText(v, c)}
					{@const open =
						expanded.has(row.key) && (!!pivot || expanded.get(row.key) === c)}
					<!-- Too much for a column: a glimpse here, all of it in the row below. -->
					<button
						class="au-expand au-long"
						aria-expanded={open}
						title={open ? t('cell.close') : t('cell.openText')}
						onclick={() => toggle(row, c)}
					>
						<SpriteIcon
							name="chevron-right"
							class="au-expand-chevron"
						/>
						<Primitive
							key={primitiveKey(row, c)}
							value={v}
							parent={parentOf(row, c)}
							hint={columnHints.get(c)}
							summary
						/>
					</button>
				{:else if isComplex(v, c)}
					{@const open =
						expanded.has(row.key) && (!!pivot || expanded.get(row.key) === c)}
					{@const list = Array.isArray(unwrap(v))}
					<!-- An object reads { its title }, a list [ its count ]: what opens, before it does. -->
					<button
						class="au-expand"
						aria-expanded={open}
						onclick={() => toggle(row, c)}
					>
						<!-- Brackets as a quiet cue (the label carries the meaning): light and tight. -->
						<span class="au-bracket">{list ? '[' : '{'}</span>
						<span>{summarize(v, columnHints.get(c)?.title)}</span>
						<span class="au-bracket">{list ? ']' : '}'}</span>
					</button>
				{:else if listShown(row, c) !== undefined}
					<!-- A joined list: each item as its field shows it (a date in the reader's format). -->
					<Primitive
						value={listShown(row, c)}
						hint={{ ...columnHints.get(c), format: 'text' }}
						{depth}
						clamp
					/>
				{:else if isPrimitive(v)}
					<Primitive
						key={primitiveKey(row, c)}
						value={v}
						parent={parentOf(row, c)}
						path={[...path, row.key, c]}
						hint={columnHints.get(c)}
						{depth}
						clamp
					/>
				{:else}
					<Value
						value={v}
						key={pivot && isComparedColumn(c) ? String(row.key) : c}
						parent={row.cells}
						path={[...path, row.key, c]}
						hint={columnHints.get(c)}
						{depth}
					/>
				{/if}
				{#if deltaOf(row, c)}
					{@const d = deltaOf(row, c)!}
					<!-- How far a changed number moved: up green, down red. -->
					<span
						class="au-delta ml-1.5 text-xs tabular-nums {d.up
							? 'text-emerald-700 dark:text-emerald-400'
							: 'text-red-700 dark:text-red-400'}"
					>
						{d.text}
					</span>
				{/if}
			</td>
		{/snippet}
		{#each strip.lead as c, i (c)}
			{@render dataCell(c, i)}
		{/each}
		{#if strip.before > 0}
			<td
				class="au-gap border-b border-line-faint p-0"
				aria-hidden="true"
			></td>
		{/if}
		{#each strip.shown as c, j (c)}
			{@render dataCell(c, strip.start + j)}
		{/each}
		{#if strip.after > 0}
			<td
				class="au-gap border-b border-line-faint p-0"
				aria-hidden="true"
			></td>
		{/if}
		{#each strip.trail as c, j (c)}
			{@render dataCell(c, strip.trailStart + j)}
		{/each}
	</tr>
	{@const openCol = openColumn(row)}
	{#if detailed.length}
		<!-- Detail columns in full, across the table; held to the visible width as it scrolls. -->
		<tr
			class="au-detail"
			data-row={row.key}
		>
			<!-- A detail's column menu, as its heading would open it: the detail has no heading. -->
			<td
				colspan={span}
				style:padding-left={treeOn
					? `${0.75 + line.depth * 1.25 + 1.125}rem`
					: undefined}
				oncontextmenu={(e) => {
					const c = (e.target as Element)
						.closest('[data-key]')
						?.getAttribute('data-key');
					if (c) columnMenu(e, columnKey(c), row.cells[c] ?? null, row.cells);
				}}
			>
				<div
					class="sticky left-3 flex flex-col gap-1"
					style:max-width={boxWidth ? `${boxWidth - 24}px` : undefined}
				>
					{#each detailed as c (c)}
						<div data-key={c}>
							{#if details.length > 1}
								<span class="mr-1.5 text-xs font-medium text-muted">
									{headers[columns.indexOf(c)]}
								</span>
							{/if}
							{#if isPrimitive(row.cells[c])}
								<Primitive
									key={primitiveKey(row, c)}
									value={row.cells[c]}
									parent={parentOf(row, c)}
									path={cellPath(row, c)}
									hint={columnHints.get(c)}
									open
								/>
							{:else}
								<Value
									value={row.cells[c]}
									key={c}
									parent={row.cells}
									path={cellPath(row, c)}
									hint={columnHints.get(c)}
									depth={depth + 1}
								/>
							{/if}
						</div>
					{/each}
				</div>
			</td>
		</tr>
	{/if}
	{#if openCol !== undefined && pivot}
		<!-- A comparison opens the whole row: each column's value under its own header. -->
		<tr>
			{#if sel.on}
				<td
					class="border-b border-line bg-subtle/60"
					class:pinned={!!pin(PIN_SELECT)}
					style:left={pin(PIN_SELECT)}
				></td>
			{/if}
			{#snippet comparedCell(c: ColumnKey)}
				{@const v = row.cells[c]}
				<td
					class="border-b border-line bg-subtle/60 px-3 py-3 align-top"
					class:pinned={!!(pin(c) || pinRight(c))}
					class:pin-edge={c === lastPinned}
					class:pin-edge-right={c === firstPinnedRight}
					style:left={pin(c)}
					style:right={pinRight(c)}
				>
					{#if c !== KEY_COLUMN && unwrap(v) !== v}
						<!-- JSON in a string: a document of its own. -->
						<JsonDocument
							value={unwrap(v)}
							key={String(row.key)}
							path={[...path, row.key, c]}
							hint={columnHints.get(c)}
							depth={depth + 1}
						/>
					{:else if c !== KEY_COLUMN && v !== undefined}
						<Value
							value={v}
							key={String(row.key)}
							parent={row.cells}
							path={[...path, row.key, c]}
							hint={columnHints.get(c)}
							depth={depth + 1}
						/>
					{/if}
				</td>
			{/snippet}
			{#each strip.lead as c (c)}
				{@render comparedCell(c)}
			{/each}
			{#if strip.before > 0}
				<td
					class="au-gap border-b border-line bg-subtle/60 p-0"
					aria-hidden="true"
				></td>
			{/if}
			{#each strip.shown as c (c)}
				{@render comparedCell(c)}
			{/each}
			{#if strip.after > 0}
				<td
					class="au-gap border-b border-line bg-subtle/60 p-0"
					aria-hidden="true"
				></td>
			{/if}
			{#each strip.trail as c (c)}
				{@render comparedCell(c)}
			{/each}
		</tr>
	{:else if openCol !== undefined}
		{@const ref = refTarget(row.cells[openCol], openCol)}
		{@const openPath = ref?.path ?? cellPath(row, openCol)}
		<tr>
			<td
				colspan={span}
				data-path={pathAttr(s, openPath)}
				class="border-b border-line bg-subtle/60 px-3 py-3"
			>
				<div
					class="sticky left-3"
					style:width="{boxWidth - 24}px"
				>
					{#if !ref && longText(row.cells[openCol], openCol)}
						<Primitive
							key={primitiveKey(row, openCol)}
							value={row.cells[openCol]}
							parent={parentOf(row, openCol)}
							path={openPath}
							hint={columnHints.get(openCol)}
							open
						/>
					{:else if !ref && unwrap(row.cells[openCol]) !== row.cells[openCol]}
						<JsonDocument
							value={unwrap(row.cells[openCol])}
							key={openCol}
							path={openPath}
							hint={columnHints.get(openCol)}
							depth={depth + 1}
						/>
					{:else}
						<Value
							value={ref ? ref.value : row.cells[openCol]}
							key={openCol}
							parent={row.cells}
							path={openPath}
							hint={columnHints.get(openCol)}
							depth={depth + 1}
						/>
					{/if}
				</div>
			</td>
		</tr>
	{/if}
{/snippet}
