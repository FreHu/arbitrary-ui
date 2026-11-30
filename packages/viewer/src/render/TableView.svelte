<script
	lang="ts"
	module
>
	// Loads views only some documents need when one first shows (lazy.ts).
	import { lazy } from './lazy';
	const TableCharts = lazy(() => import('./TableCharts.svelte'));
	const CandleChart = lazy(() => import('./CandleChart.svelte'));
	const TreemapChart = lazy(() => import('./TreemapChart.svelte'));
	const ColumnSummary = lazy(() => import('./ColumnSummary.svelte'));
</script>

<script lang="ts">
	import { inBackground, startInBackground } from './in-background';
	import { tooltip } from './tooltip';
	import { hiddenText } from './HiddenText.svelte';
	import { arrowsBetweenButtons, treeKey } from './tab-keys';
	import { below } from './floating';
	import { tick, untrack, type Snippet } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { baseCurrency } from '@arbitrary-ui/core/infer/convert';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import {
		listProjection,
		timeProjection
	} from '@arbitrary-ui/core/infer/project';

	import {
		encodedKind,
		isCutShort,
		isPrimitive,
		isSeries,
		isComparedColumn,
		joinNotes,
		isShortNumberList,
		KEY_COLUMN,
		NOTE_COLUMN,
		SMALL_TABLE,
		imageField,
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
	import { refOf } from '@arbitrary-ui/core/infer/refs';
	import {
		GROUP_COUNT,
		GROUP_ROWS,
		aggregate,
		aggregatesFor,
		commonFields,
		columnText,
		toCsv,
		toTsv,
		type SortDir
	} from '@arbitrary-ui/core/infer/table';
	import {
		groupSegments,
		type TreeGroup,
		type TreeNode
	} from '@arbitrary-ui/core/infer/tree';
	import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
	import type { CompareRules } from '@arbitrary-ui/core/infer/compare';
	import {
		EACH,
		measureParts,
		unitsLike,
		type ChartKind,
		type GroupPeriod,
		type FieldOptions,
		type Path
	} from '@arbitrary-ui/core/infer/aui';
	import {
		amountOf,
		isEmpty,
		isPlainObject
	} from '@arbitrary-ui/core/infer/guards';
	import { exactSum } from '@arbitrary-ui/core/infer/exact-sum';
	import {
		formatValue,
		keyTooltip,
		nestedJson,
		opensBelow,
		type Formatted,
		type UnclearFix
	} from '@arbitrary-ui/core/infer/values';
	import IconLayoutDashboard from '~icons/lucide/layout-dashboard';
	import type { TreemapNode } from './TreemapChart.svelte';
	import ValueStrip, { type StripPick } from './ValueStrip.svelte';
	import { bucketLabel } from '@arbitrary-ui/core/infer/buckets';
	import { edgeDay } from '@arbitrary-ui/core/infer/value-strip';
	import {
		sameFilter,
		type ColumnFilter
	} from '@arbitrary-ui/core/infer/filters';

	/** Sets how many rows a table needs before its headings show their strips: fewer, and you read the rows. */
	const STRIP_MIN_ROWS = 20;
	import { moneyOf } from '@arbitrary-ui/core/infer/money';

	import EmptyValue from './EmptyValue.svelte';
	import FieldIcon from './FieldIcon.svelte';
	import { fieldKind, type FieldKind } from './field-kinds';
	import { copyFormats, copyText, fillCopy, type Copied } from './clipboard';
	import { totalText } from './table-figures';
	import {
		toHtmlTable,
		numberFormatOf,
		toMarkdownTable,
		type ShownCell
	} from '@arbitrary-ui/core/infer/copy-formats';
	import { downloadCsvFile } from './download';
	import FilterChips from './FilterChips.svelte';
	import FilterMenu, { type ValueNaming } from './FilterMenu.svelte';
	import ColumnSettings from './ColumnSettings.svelte';
	import IconSettings from '~icons/lucide/sliders-horizontal';
	import GroupedTable from './GroupedTable.svelte';
	import JsonDocument from './JsonDocument.svelte';
	import MaximizeButton from './MaximizeButton.svelte';
	import Pager from './Pager.svelte';
	import TableModes from './TableModes.svelte';
	import { toolbarNote } from './toolbar-note.svelte';
	import './palette.css';
	import { PinOffsets } from './pins.svelte';
	import {
		columnStrip,
		estimateWidth,
		MIN_COLUMN_WIDTH,
		sameStrip
	} from './column-window';
	import { WindowedColumns } from './column-window.svelte';
	import {
		LANDSCAPE_PX,
		onPrint,
		PORTRAIT_PX,
		printing
	} from './printing.svelte';

	import { RowSelection } from './selection.svelte';
	import SelectionActions from './SelectionActions.svelte';
	import SelectionCount from './SelectionCount.svelte';

	import TotalsRow from './TotalsRow.svelte';

	import { SAMPLE_SIZE } from '@arbitrary-ui/core/infer/sample';
	import {
		addColumnItems,
		uniqueAmong,
		filterItem,
		colorItem,
		columnHeaderActions,
		columnItem,
		columnsItems,
		convertItems,
		copyItem,
		datesItem,
		formatItem,
		numberItem,
		settleItem,
		textItem,
		maskItem,
		rowsItem,
		sortItem,
		totalItems
	} from './table-menu';
	import ContextMenu from './ContextMenu.svelte';
	import { numbered, type MenuItem } from './menu';
	import {
		commandItems,
		commandsOn as hostCommandsOn,
		pickedOn as hostPickedOn,
		runClick,
		runKey,
		type RowEdit
	} from './row-commands';
	import RenameField from './RenameField.svelte';
	import IconChevronsDownUp from '~icons/lucide/chevrons-down-up';
	import IconChevronsUpDown from '~icons/lucide/chevrons-up-down';
	import IconCircleDashed from '~icons/lucide/circle-dashed';
	import IconCalculator from '~icons/lucide/calculator';
	import IconNote from '~icons/lucide/sticky-note';
	import NoteEditor from './NoteEditor.svelte';
	import {
		itemKeyField,
		itemNote,
		noteOn,
		withNote
	} from '@arbitrary-ui/core/infer/notes';
	import type { ItemNotes } from '@arbitrary-ui/core/infer/aui';
	import IconCopy from '~icons/lucide/copy';
	import IconDownload from '~icons/lucide/download';
	import IconCornerDownRight from '~icons/lucide/corner-down-right';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import SpriteIcon from './SpriteIcon.svelte';
	import CutMark from './CutMark.svelte';
	import IconChevronUp from '~icons/lucide/chevron-up';
	import IconColumns from '~icons/lucide/columns-3';
	import IconBraces from '~icons/lucide/braces';
	import IconEllipsis from '~icons/lucide/ellipsis';
	import IconListChecks from '~icons/lucide/list-checks';
	import IconSigma from '~icons/lucide/sigma';
	import IconMaximize from '~icons/lucide/maximize';
	import IconMinimize from '~icons/lucide/minimize';
	import IconSearch from '~icons/lucide/search';
	import IconTriangleAlert from '~icons/lucide/triangle-alert';
	import IconCircleQuestionMark from '~icons/lucide/circle-question-mark';
	import IconX from '~icons/lucide/x';
	import { maximize, restoreOnEscape, toggleOnShortcut } from './maximize';
	import {
		ARIA_SORT,
		BUTTON,
		cellLayout,
		ICON_BUTTON,
		LONG_TEXT,
		PIN_INDEX,
		PIN_SELECT,
		type Strip,
		type TableMode,
		type Total
	} from './table-view';
	import {
		countFormatter,
		fieldChoiceKey,
		keyNoteAt,
		inTable,
		invalidTitle,
		keyMarkAt,
		layoutKey,
		markInTable,
		pathAttr,
		revealBelow,
		settings,
		variantAt
	} from './context';
	import Primitive from './Primitive.svelte';
	import { branchNames, openBranch } from './variants';
	import { candlesOf } from '@arbitrary-ui/core/infer/candles';
	import { TableChartState } from './table-charts.svelte';
	import { ColumnModel } from './column-model.svelte';
	import { hiddenColumnsTitle } from './table-columns';
	import { RowView, type TreeSource } from './row-view.svelte';
	import { RowWindow } from './row-window.svelte';
	import { everyRowPattern, tableViewEdits } from './view-edits';
	import { CLOCK_READINGS } from '@arbitrary-ui/core/infer/durations';
	import { offerViewEdits } from './view-edits-offer.svelte';
	import { cellPath as cellPathIn, cellRef, formatKey } from './cells';
	import { followPointer } from './drag';
	import Sparkline from './Sparkline.svelte';

	import Value from './Value.svelte';

	let {
		columns: columnsProp,
		rows: rowsProp,
		path = [],
		fieldOptions,
		depth = 0,
		labels,
		groupable = true,
		columnOverrides,
		pivot = false,
		segments,
		compareRules,
		comparisonMenu,
		compareItems,
		nested: nestedProp,
		belowToolbar,
		previous,
		passed,
		expected,
		onlyIn,
		calculated,
		cellText,
		onmatched,
		oncode,
		startCards,
		onstarted,
		placeOf,
		onsplit
	}: {
		columns: ColumnKey[];
		rows: Row[];
		path?: Path;
		fieldOptions?: FieldOptions;
		depth?: number;
		/** Sets header names for synthetic columns, e.g. a grouped view's counts. */
		labels?: Record<string, string>;
		/** Is false for a grouped view's own table, which shouldn't be grouped again. */
		groupable?: boolean;
		/** Layers options over the resolved ones, e.g. a grouped view's already-converted sums. */
		columnOverrides?: Record<string, FieldOptions>;
		/** Rows are key paths and columns e.g. languages: absent cells are "missing", the footer counts coverage. */
		pivot?: PivotKind | false;
		/** Pivot only: holds each row key's path segments, for showing keys as a tree. */
		segments?: Map<string, string[]>;
		/** Pivot only: holds what the comparison lets pass as the same (the `compare` options). */
		compareRules?: CompareRules;
		/** Pivot only: adds the comparison's own controls, beside its differences toggle. */
		comparisonMenu?: Snippet;
		/**
		 * Lists a comparison's lines for a field in its menu: a pivot's for the right-clicked line, a diff's
		 * for the column. `row` is the right-clicked line, none on a heading.
		 */
		compareItems?: (
			column: ColumnKey,
			row: Row['key'] | undefined
		) => MenuItem[];
		/** Is set by a grouped view for its own table, which sits where the table would, not in a row. */
		nested?: boolean;
		/** Shows, between the toolbar and the table, a grouped view's grouping bar and chart. */
		belowToolbar?: Snippet;
		/** Holds a diff's changed cells, by row: what each held before, shown struck through. */
		previous?: Map<RowKey, Record<string, unknown>>;
		/**
		 * Holds, per row, the cells whose values differ but that a comparison's rule lets pass, each with the
		 * value it differs from: shown faintly, so a rule never hides a difference without a trace.
		 */
		passed?: Map<RowKey, Record<string, unknown>>;
		/** Holds, per row, the cells that changed as an expected change says, each with its note. */
		expected?: Map<RowKey, Record<string, string | undefined>>;
		/** Marks a diff's rows only one side has: totals count them on that side only. */
		onlyIn?: Map<RowKey, 'before' | 'after'>;
		/** Lists columns the caller calculated, e.g. a grouped view's counts and sums: marked as such. */
		calculated?: ColumnKey[];
		/**
		 * Gives the text a cell shows in place of its value's, and its tooltip, where the caller has one:
		 * a grouped view's sum in several currencies, one total each.
		 */
		cellText?: (
			row: Row,
			c: ColumnKey
		) => { text: string; title?: string } | undefined;
		/** Reports the rows the search and filters leave, each time they change: for a view that shows them too. */
		onmatched?: (rows: Row[]) => void;
		/** Shows the table as written in the file instead (`view: "code"`); unset, the menu doesn't offer it. */
		oncode?: () => void;
		/** Opens it as cards (`true`) or rows (`false`), as picked above its code; unset, as it was. */
		startCards?: boolean;
		/** Says startCards was taken: a table made again later opens as the reader left it. */
		onstarted?: () => void;
		/**
		 * Finds where a cell sits in the document, for rows gathered from many places (a table split into
		 * its lists' objects); unset, a cell sits at the table's path, its row, its column.
		 */
		placeOf?: (row: RowKey, c: ColumnKey) => Path | undefined;
		/** Splits the table into a row per object of a column's lists; unset, the menu doesn't offer it. */
		onsplit?: (c: ColumnKey) => void;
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
	/** Marks a table inside another table's opened row: that table scrolls, this one just grows. */
	const nested = untrack(() => nestedProp) ?? inTable();
	markInTable();

	const cm = new ColumnModel({
		rows: () => inputRows,
		columns: () => baseColumns,
		fieldOptions: () => fieldOptions,
		path: () => path,
		overrides: () => columnOverrides,
		pivot: () => pivot,
		labels: () => labels,
		settings: s,
		layout: layoutKey(
			untrack(() => path),
			untrack(() => groupable) ? '' : 'grouped'
		)
	});
	const fmtCount = countFormatter();
	/** Names the search box, for a screen reader too: a placeholder alone goes once typed in. */
	const searchLabel = $derived(
		t('table.searchPlaceholder', {
			count: cm.rows.length,
			n: fmtCount(cm.rows.length)
		})
	);
	const hiddenTitle = $derived(hiddenColumnsTitle(cm.hiddenLabels, fmtCount));
	/** Builds a pivot's keys as a tree, else the column a `tree` option names, split at its slashes. */
	const treeSource = $derived.by((): TreeSource | undefined => {
		if (pivot)
			return segments
				? {
						column: KEY_COLUMN,
						segments: (r) => segments.get(String(r.key)) ?? [String(r.key)]
					}
				: undefined;
		const column = fieldOptions?.tree;
		return column
			? {
					column,
					segments: (r) => {
						const v = r.cells[column];
						const parts =
							typeof v === 'string' || typeof v === 'number'
								? String(v).split('/').filter(Boolean)
								: [];
						return parts.length ? parts : [String(r.key)];
					}
				}
			: undefined;
	});
	const rv = new RowView({
		columns: cm,
		fieldOptions: () => fieldOptions,
		pivot: () => pivot,
		segments: () => segments,
		tree: () => treeSource,
		compareRules: () => compareRules,
		expected: () => expected,
		previous: () => previous,
		onlyIn: () => onlyIn,
		settings: s,
		count: fmtCount
	});
	const { filters, differs, isOpen, toggleGroup, mixedMoney } = rv;
	/** Words the search's count beside its box: found so far and how far it got, stopped, or done. */
	const searchReadout = $derived.by(() => {
		const counts = {
			matched: fmtCount(rv.sorted.length),
			total: fmtCount(cm.rows.length)
		};
		const { progress, stopped } = rv.searched;
		const percent = (p: number) => Math.floor(p * 100) / 100;
		if (progress !== undefined)
			return t('table.searchingMatches', {
				...counts,
				percent: percent(progress)
			});
		if (stopped !== undefined)
			return t('table.searchStopped', {
				...counts,
				percent: percent(stopped)
			});
		return t('table.searchMatches', counts);
	});
	$effect(() => {
		const matched = rv.filtered;
		if (onmatched) untrack(() => onmatched(matched));
	});
	const { signed } = cm;
	const setSort = (c: ColumnKey | undefined, dir?: SortDir) =>
		rv.setSort(c, dir);
	const toggleSort = (c: ColumnKey) => rv.toggleSort(c);
	/** Finds the column's place in the sort, from 0; -1 when the rows aren't sorted by it. */
	const sortPlace = (c: ColumnKey) =>
		rv.sortKeys.findIndex((k) => k.column === c);
	const {
		userDateFormats,
		userConversions,
		userHidden,
		userPins,
		userDetails,
		userWidths,
		userAggregates,
		userScales,
		listShown,
		parentOf,
		isDateColumn,
		conversionOf,
		isHidden,
		isDetail,
		pinSide,
		aggLabel,
		scaleOf,
		cellScale,
		aggregateOf,
		labelOf,
		kindOf,
		colorPosition
	} = cm;

	/**
	 * Holds grouping and chart as the option sets them, until the user picks; a changed option (edited, or
	 * another document with the same columns) applies again. Primitives, so a new option object
	 * with the same values leaves the user's choice alone.
	 */
	const groupFromOptions = $derived(fieldOptions?.groupBy);
	const chartFromOptions = $derived(fieldOptions?.chart);
	const splitFromOptions = $derived(fieldOptions?.split);
	const measureFromOptions = $derived(fieldOptions?.measure);
	let groupBy = $derived<ColumnKey | undefined>(groupFromOptions);
	const activeGroup = $derived(
		groupBy && cm.available.includes(groupBy) ? groupBy : undefined
	);
	/** Holds the period a date column groups by, as the options set it or as picked; unset picks one from the dates' span. */
	let dateBucket = $derived<GroupPeriod | undefined>(fieldOptions?.period);

	/**
	 * The grouped table can't resolve a converted column's options by path, so hand them over; its
	 * group rows carry per-currency rate fields, so their sources must not be converted again.
	 */
	const groupOverrides = $derived(
		Object.fromEntries([
			...[...cm.convertedFrom.keys()].map((key) => [
				key,
				cm.columnOptions.get(key) ?? {}
			]),
			...[...cm.conversions.keys()].map((src) => [src, { convert: undefined }])
		])
	);

	let chart = $derived<ChartKind | undefined>(chartFromOptions);
	let split = $derived<ColumnKey | undefined>(splitFromOptions);
	let pieMeasure = $derived(measureFromOptions ?? GROUP_COUNT);
	/** Shows the summary of every column in the rows' place (ColumnSummary): the … menu's Summarize columns. */
	let summarizing = $state(false);

	let menu = $state<{
		x: number;
		y: number;
		column?: ColumnKey;
		cell?: unknown;
		/** Holds the right-clicked cell's row, which formats its value (a currency beside an amount). */
		cells?: Row['cells'];
		/** Holds the right-clicked row, for the host's own actions on it. */
		row?: Row['key'];
		/** Marks a menu opened from the toolbar's columns button: the column list. */
		columns?: true;
		/** Holds the right-clicked group line of a tree, for the host's actions on it and opening all below. */
		group?: TreeGroup;
		/** Marks a menu opened from the toolbar's … button: `all` its tools, `code` only the way to code (a small table's). */
		more?: 'all' | 'code';
		/** Marks the Copy as… menu: the formats to copy the picked block in. */
		copyAs?: true;
		/** Marks a heading menu opened from its filter's More: it leaves out Filter, open already. */
		fromFilter?: true;
	}>();
	/**
	 * Lists the … button's menu: what the toolbar has no room for. Picking items, showing the table as
	 * code, filling the window with it; a small table's toolbar only the way to code.
	 */
	function moreItems(which: 'all' | 'code'): MenuItem[] {
		// Each item has the check slot, Select items' alone ever marked: their icons line up.
		const code: MenuItem[] = oncode
			? [
					{
						label: t('menu.showAsCode'),
						icon: IconBraces,
						checked: false,
						onclick: oncode
					}
				]
			: [];
		if (which === 'code') return code;
		return [
			{
				label: t('table.selectItems'),
				icon: IconListChecks,
				checked: sel.on,
				onclick: () => sel.setOn(!sel.on)
			},
			// A table made from the data: a summary's or a grouped view's table has nothing more to sum up.
			...(groupable
				? [
						{
							label: t('table.summarizeColumns'),
							icon: IconSigma,
							checked: summarizing,
							onclick: () => (summarizing = !summarizing)
						}
					]
				: []),
			...code,
			{
				label: maximized ? t('table.restoreSize') : t('common.maximize'),
				icon: maximized ? IconMinimize : IconMaximize,
				checked: false,
				shortcut: 'Shift+F11',
				onclick: () => setMaximized(!maximized)
			}
		];
	}
	/** Lists a group line's menu: the host's commands on it, then opening or closing all below it. */
	function groupItems(g: TreeGroup): MenuItem[] {
		const own = commandItems(s.groupCommands?.(path, groupSegments(g)) ?? []);
		return [
			...own,
			...(own.length ? [{ separator: true } as const] : []),
			{
				label: t('table.expandAll'),
				icon: IconChevronsUpDown,
				onclick: () => rv.setOpenBelow(g, true)
			},
			{
				label: t('table.collapseAll'),
				icon: IconChevronsDownUp,
				onclick: () => rv.setOpenBelow(g, false)
			}
		];
	}
	/** Opens a group line's menu where it was clicked, or under its button from the keyboard. */
	function openGroupMenu(e: MouseEvent, g: TreeGroup) {
		e.preventDefault();
		const button = (e.currentTarget as Element).querySelector('.group-toggle');
		const at =
			e.clientX || e.clientY || !button
				? { x: e.clientX, y: e.clientY }
				: below(button);
		menu = { ...at, group: g };
	}
	// Derives the items so check marks follow toggles while the menu stays open.
	const menuItems = $derived.by(() => {
		if (!menu) return [];
		if (menu.group) return groupItems(menu.group);
		if (menu.columns) return columnList();
		if (menu.more) return moreItems(menu.more);
		if (menu.copyAs) return copyAsItems();
		// A row the host acts on (a file) gets its commands alone; its column's menu stays on the heading.
		const host = hostRowItems(menu.row);
		return host.length
			? host
			: buildMenu(menu.column, menu.cell, menu.cells, menu.row);
	});

	function columnMenu(
		e: MouseEvent,
		column: ColumnKey | undefined,
		cell?: unknown,
		cells?: Row['cells'],
		row?: Row['key']
	) {
		e.preventDefault();
		menu = {
			x: e.clientX,
			y: e.clientY,
			column,
			cell,
			cells,
			row
		};
	}

	/**
	 * Names the field this table's items are told apart by, which notes on them are kept by: the one
	 * comparing matches them by, else the best key the rows have. None in a pivot or a group's table,
	 * whose rows aren't the data's items, or where no field's values are all different.
	 */
	const noteKeyField = $derived.by(() => {
		if (pivot || !groupable) return undefined;
		const by = fieldOptions?.compare ? fieldOptions.compare.by : undefined;
		return itemKeyField(
			cm.rows.map((r) => r.cells),
			by
		) as ColumnKey | undefined;
	});
	/** Holds the notes as the reader changed them here, over the options'; untouched, undefined. */
	let userNotes = $state<ItemNotes>();
	const notes = $derived(userNotes ?? fieldOptions?.notes);
	/** Holds the note being written: where its popup opens, on which item, and on which field (none: the item). */
	let noteEditing = $state<{
		x: number;
		y: number;
		key: string;
		field?: string;
		title: string;
	}>();
	/** Gives the key a row's item is kept by in the notes; none where the table has no key field. */
	function itemKeyOf(row: Row): string | undefined {
		if (noteKeyField === undefined) return undefined;
		const v = row.cells[noteKeyField];
		return isPrimitive(v) && v !== null ? String(v) : undefined;
	}
	/** Finds the note a cell shows: the item's on its key field's cell, else the value's. */
	function noteText(row: Row, c: ColumnKey): string | undefined {
		const key = itemKeyOf(row);
		if (!key || noteKeyField === undefined) return undefined;
		return c === noteKeyField
			? itemNote(notes, key, noteKeyField)
			: noteOn(notes, key, String(c));
	}
	/**
	 * Lists a right-clicked row's Note line: a button for the value, one for the item, marked where a
	 * note is there to edit. Only where the host can save them; a table without a key field says why
	 * it takes none.
	 */
	function noteItems(
		column: ColumnKey,
		row: Row['key'] | undefined
	): MenuItem[] {
		if (row === undefined || !s.viewEdits || pivot || !groupable) return [];
		const line = cm.rows.find((r) => r.key === row);
		if (!line) return [];
		if (noteKeyField === undefined)
			return [
				{
					label: t('notes.note'),
					options: [
						{
							label: t('notes.onThisItem'),
							onclick: () => {},
							disabled: true
						}
					],
					note: t('notes.noKey')
				}
			];
		const at = { x: menu?.x ?? 0, y: menu?.y ?? 0 };
		const key = itemKeyOf(line)!;
		const onValue = column !== noteKeyField;
		const open = (field?: string) =>
			(noteEditing = {
				...at,
				key,
				field,
				title: field
					? t('notes.onValue', { field: labelOf(column), item: key })
					: t('notes.onItem', { item: key })
			});
		const valueNote = noteOn(notes, key, String(column));
		const itemHas = itemNote(notes, key, noteKeyField);
		return [
			{
				label: t('notes.note'),
				options: [
					...(onValue
						? [
								{
									label: t('notes.onThisValue'),
									title: valueNote ? t('notes.editValue') : t('notes.addValue'),
									checked: !!valueNote,
									onclick: () => open(String(column))
								}
							]
						: []),
					{
						label: t('notes.onThisItem'),
						title: itemHas ? t('notes.editItem') : t('notes.addItem'),
						checked: !!itemHas,
						onclick: () => open()
					}
				]
			}
		];
	}

	/**
	 * Makes the setter of the column's field options from its menu, where the host can save them: a column
	 * of the data's own, not one pulled up, calculated or converted, which has no field of its own.
	 */
	function fieldSetter(column: ColumnKey) {
		const choices = s.fieldChoices;
		if (
			!choices
			|| !s.viewEdits
			|| pivot
			|| !groupable
			|| column === KEY_COLUMN
			|| column === VALUE_COLUMN
			|| cm.projections.includes(column)
			|| cm.convertedFrom.has(column)
			|| calculated?.includes(column)
		)
			return undefined;
		return optionSetter([...path, EACH, column]);
	}
	/** Makes the setter of options at `at` (a column of every row, or the table), kept until Save view writes them. */
	function optionSetter(at: Path) {
		const choices = s.fieldChoices!;
		return <O extends keyof FieldOptions>(
			option: O,
			value: FieldOptions[O] | undefined
		) =>
			choices.set(fieldChoiceKey(everyRowPattern(at), option), {
				path: at,
				option,
				value: value ?? null
			});
	}
	/**
	 * Lists the column's settings for how its values read, where fieldSetter allows them: Format, Number,
	 * what its unclear values mean, Text, Mask, and whether it names the items.
	 */
	function fieldItems(
		column: ColumnKey,
		row: Row['key'] | undefined
	): MenuItem[] {
		const set = fieldSetter(column);
		if (!set) return [];
		const own = cm.columnOptions.get(column);
		const shown = formatSample(column, row);
		const formatted = (options: FieldOptions) =>
			formatValue(column, shown!.value, shown!.cells, s.format, options);
		// A column of lists or objects: no format or text style shows a structure; a mask still redacts it.
		const structure = shown !== undefined && !isPrimitive(shown.value);
		const items: MenuItem[] = [];
		if (!structure || own?.format)
			items.push(
				formatItem({
					current: own?.format,
					preview:
						shown
						&& ((format) => {
							const f = formatted({ ...own, format });
							// A format that can't show the value leaves it as detected, of another kind.
							return format === undefined || f.kind === format
								? f.text
								: undefined;
						}),
					set: (format) => set('format', format),
					detected: detectedName(column, shown, own),
					language: {
						current: own?.language,
						set: (lang) => set('language', lang)
					}
				})
			);
		if (chartsNumbers(column))
			items.push(
				numberItem({
					own,
					money: cm.fieldKindOf(column) === 'money',
					preview: shown && ((options) => formatted(options).text),
					set
				})
			);
		const settle = settleFor(column, own);
		if (settle)
			items.push(
				settleItem({
					fix: settle,
					current: own?.[settle.option],
					zone:
						s.format?.timeZone
						?? Intl.DateTimeFormat().resolvedOptions().timeZone,
					set: (value) => set(settle.option, value)
				})
			);
		if (!structure || own?.text || own?.ellipsis)
			items.push(
				textItem({
					styles: own?.text ?? [],
					ellipsis: own?.ellipsis,
					set: (styles) => set('text', styles),
					setEllipsis: (e) => set('ellipsis', e)
				})
			);
		items.push(
			maskItem({
				current: own?.mask,
				sample: maskSample(column, row),
				set: (mask) => set('mask', mask)
			})
		);
		return items;
	}
	/** Lists how the column's values look in the table: its colors and its dates' style. Every host has them. */
	function lookItems(column: ColumnKey): MenuItem[] {
		const items: MenuItem[] = [];
		const range = cm.ranges[cm.columns.indexOf(column)];
		if (range && kindOf(column) === 'measure')
			items.push(
				colorItem(
					range,
					scaleOf(column),
					(sc) => userScales.set(column, sc),
					spanSetter(column)
				)
			);
		if (isDateColumn(column))
			items.push(
				datesItem(cm.columnOptions.get(column)?.dateFormat ?? 'auto', (style) =>
					userDateFormats.set(column, style)
				)
			);
		return items;
	}
	/** Holds the column whose settings panel is open, and the row it was opened on, for the previews. */
	let settingsOf = $state<{ column: ColumnKey; row?: Row['key'] }>();
	/** Builds the settings panel of a column: its name, then how its values read, then its part in the table. */
	const settingsPanel = $derived.by(() => {
		if (!settingsOf) return undefined;
		const { column, row } = settingsOf;
		if (!cm.available.includes(column)) return undefined;
		const set = fieldSetter(column);
		const title = fieldOptions?.title;
		const own = cm.columnOptions.get(column);
		return {
			column,
			title: labelOf(column),
			kind: cm.fieldKindOf(column),
			label: set && {
				value: labelOf(column),
				set: (text: string) => set('label', text || undefined)
			},
			description: set && {
				value: own?.description ?? '',
				set: (text: string) => set('description', text.trim() || undefined)
			},
			sections: [
				{
					heading: t('columnSettings.shows'),
					items: [...fieldItems(column, row), ...lookItems(column)]
				},
				{
					heading: t('columnSettings.inTable'),
					items: set
						? [
								{
									label: t('menu.namesItems'),
									checked: title === column,
									onclick: () =>
										optionSetter(path)(
											'title',
											title === column ? undefined : column
										)
								}
							]
						: []
				}
			].filter((section) => section.items.length)
		};
	});
	/**
	 * Lets the column's filter rename its values and color its chips, through the `values` and `tones`
	 * options, where fieldSetter allows them.
	 */
	function valueNaming(column: ColumnKey): ValueNaming | undefined {
		const set = fieldSetter(column);
		if (!set) return undefined;
		const own = cm.columnOptions.get(column);
		const kind = cm.fieldKindOf(column);
		/** Gives `map` with `key` set to `value`, or without it; no map once it's empty. */
		const withKey = <V,>(
			map: Record<string, V> | undefined,
			key: string,
			value: V | undefined
		) => {
			const next = { ...map };
			if (value === undefined) delete next[key];
			else next[key] = value;
			return Object.keys(next).length ? next : undefined;
		};
		return {
			tones: kind === 'chip' || kind === 'bool' || own?.format === 'chip',
			toneOf: (key) => own?.tones?.[key],
			rename: (key, name) => set('values', withKey(own?.values, key, name)),
			setTone: (key, tone) => set('tones', withKey(own?.tones, key, tone))
		};
	}
	/** Makes the Color line's range field, where fieldSetter allows it: numbers bare, so typing them back reads them. */
	function spanSetter(column: ColumnKey) {
		const set = fieldSetter(column);
		if (!set) return undefined;
		return {
			current: cm.columnOptions.get(column)?.range,
			text: (n: number) => String(Number(n.toPrecision(6))),
			set: (span: [number, number] | undefined) => set('range', span)
		};
	}
	/**
	 * Names what settles the column's values where the data doesn't: what its heading's mark asks for,
	 * or the option that already settles it, so it can be changed back.
	 */
	function settleFor(
		column: ColumnKey,
		own: FieldOptions | undefined
	): UnclearFix | undefined {
		const fix = cm.unclearFix[cm.columns.indexOf(column)];
		if (fix) return fix;
		if (own?.sourceZone) return { option: 'sourceZone' };
		if (own?.sourceClock)
			return { option: 'sourceClock', values: CLOCK_READINGS };
		if (own?.sourceUnit)
			return { option: 'sourceUnit', values: unitsLike(own.sourceUnit) };
		return undefined;
	}
	/** Names the kind a column's value is read as without a format option, as its icon names it: "Date and time". */
	function detectedName(
		column: ColumnKey,
		shown: { value: unknown; cells: Row['cells'] } | undefined,
		own: FieldOptions | undefined
	): string | undefined {
		if (!shown) return undefined;
		const kind = fieldKind(column, shown.value, shown.cells, s.format, {
			...own,
			format: undefined
		});
		// The `other` kind takes the message's own `other` line, which its arguments' type doesn't list.
		return (
			kind
			&& t('value.fieldKind', { kind: kind as Exclude<FieldKind, 'other'> })
		);
	}
	/**
	 * Finds a value of the column as it shows, with its row, for the formats' previews: the right-clicked
	 * row's, else the first filled one among the first rows shown.
	 */
	function formatSample(column: ColumnKey, row: Row['key'] | undefined) {
		const rows =
			row === undefined
				? rv.sorted.slice(0, 50)
				: cm.rows.filter((r) => r.key === row);
		for (const r of rows) {
			const value = r.cells[column];
			if (!isEmpty(value)) return { value, cells: r.cells };
		}
		return undefined;
	}
	/**
	 * Finds a value of the column as the file writes it, for the masks' previews: the right-clicked row's,
	 * else the first filled one among the first rows shown.
	 */
	function maskSample(
		column: ColumnKey,
		row: Row['key'] | undefined
	): string | number | undefined {
		const keys =
			row === undefined ? rv.sorted.slice(0, 50).map((r) => r.key) : [row];
		for (const key of keys) {
			const v = s.unmasked?.([...path, key, column]);
			if ((typeof v === 'string' && v !== '') || typeof v === 'number')
				return v;
		}
		return undefined;
	}

	/** Holds a row's cell turned into a field by a host's command (a file renamed in place). */
	let editing = $state<{ row: Row['key']; edit: RowEdit }>();
	/** Holds the column whose heading shows as a field to rename it. */
	let renaming = $state<ColumnKey>();
	/**
	 * Makes the edit that renames a column from its heading, as the `label` option: empty text gives the
	 * name back. None where fieldSetter allows no options.
	 */
	function renameEdit(c: ColumnKey): RowEdit | undefined {
		const set = fieldSetter(c);
		if (!set) return undefined;
		return {
			column: String(c),
			value: labelOf(c),
			label: t('menu.renameLabel', { column: labelOf(c) }),
			save: (text) => {
				set('label', text || undefined);
				return Promise.resolve(undefined);
			}
		};
	}
	/** Opens a host's edit in the row `row`. */
	const editOn = (row: Row['key']) => (edit: RowEdit) =>
		(editing = { row, edit });

	/** Lists the host's commands on a row; none in a pivot, whose rows are no row of the data. */
	const commandsOn = (row: Row['key']) =>
		pivot ? [] : hostCommandsOn(s.rowCommands, path, row);

	/** Lists the host's commands on several picked rows at once. */
	const pickedOn = (rows: readonly Row[]) =>
		pivot ? [] : hostPickedOn(s.pickedCommands, path, rows);

	/** Lists the host's commands on the right-clicked row, which then make its whole menu. */
	function hostRowItems(row: Row['key'] | undefined): MenuItem[] {
		return row === undefined ? [] : commandItems(commandsOn(row), editOn(row));
	}

	/**
	 * Lists the column's actions, sort and display choices first; copying after; columns to project
	 * from it last, as the list can run long. A small table has no toolbar, so selecting,
	 * maximizing and the column list come here instead.
	 */
	function buildMenu(
		column: ColumnKey | undefined,
		cell: unknown,
		cells: Row['cells'] | undefined,
		row?: Row['key']
	): MenuItem[] {
		const items: MenuItem[] = [];
		// Named once at the top, so the actions below don't each repeat it.
		if (column) {
			const line = filters.menuLine(column, cell, cells);
			const filterHere = line && filterItem(line);
			const kind = cm.fieldKindOf(column);
			// Read up to SAMPLE_SIZE rows as the menu opens, never more: all of a smaller table,
			// certain; a bigger table's first rows, only an option.
			const found = uniqueAmong(cm.rows, column);
			const unique = found === 'all';
			const uniqueNote = found && uniqueSaid(found);
			items.push(
				{
					title: labelOf(column),
					kind,
					subtitle:
						kind
						&& [
							t('value.fieldKind', {
								kind: kind as Exclude<FieldKind, 'other'>
							}),
							...(uniqueNote ? [uniqueNote] : [])
						].join(' · '),
					actions: columnHeaderActions({
						canHide: cm.columns.length > 1,
						hide: () => userHidden.set(column, true),
						pinned: pinSide(column),
						pin: (side) => userPins.set(column, side),
						detail: isDetail(column),
						toggleDetail: () => userDetails.set(column, !isDetail(column))
					})
				},
				// First under the title: the one click a right-clicked value is most often for.
				...(filterHere ? [filterHere] : []),
				...(compareItems?.(column, row) ?? []),
				...columnSections(column, kind, unique),
				{
					label: t('columnSettings.open'),
					icon: IconSettings,
					onclick: () => (settingsOf = { column, row })
				},
				...noteItems(column, row)
			);
		}
		// The column's values from the rows on offer: the selection if any, else all matching.
		const of = sel.on && sel.rows.length ? sel.rows : rv.sorted;
		const cellText = isPrimitive(cell)
			? String(cell ?? '')
			: stringify(cell, 2);
		items.push(
			{ separator: true },
			copyItem({
				value: cell === undefined ? undefined : cellText,
				copy: (s) => {
					copyText(s, box);
				},
				column:
					column
					&& ((sep) => {
						copyText(columnText(of, column, sep), box);
					}),
				csv: {
					copy: () => {
						copyText(csvText(), box);
					},
					download: () => downloadCsv()
				}
			})
		);
		if (oncode) items.push({ label: t('menu.showAsCode'), onclick: oncode });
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
		if (column) items.push(...addColumnItems(cm.addableFields(column)));
		return items;
	}

	/** Says what reading a column found unique: every value, or the first ones read of a bigger table. */
	function uniqueSaid(found: 'all' | 'first'): string {
		if (found === 'all')
			return t('filter.allUnique', {
				n: fmtCount(cm.rows.length),
				count: cm.rows.length
			});
		return t('filter.firstUnique', {
			n: fmtCount(SAMPLE_SIZE),
			count: SAMPLE_SIZE
		});
	}

	function columnList(): MenuItem[] {
		return columnsItems({
			columns: cm.available.map((c) => ({
				key: c,
				label: labelOf(c),
				shown: !isHidden(c),
				detail: isDetail(c)
			})),
			hiddenCount: cm.hiddenCount,
			showAll: () => {
				if (cm.cards) cm.setCards(false);
				for (const c of cm.available) userHidden.set(c, false);
			},
			toggle: (c) => {
				// Shown again among cards, it joins them.
				if (isHidden(c) && cm.cards) cm.toggleDetail(c);
				else userHidden.set(c, !isHidden(c));
			},
			toggleDetail: cm.toggleDetail,
			cards: cm.cards,
			visibleCount: cm.columns.length
		});
	}

	function groupOn(column: ColumnKey) {
		groupBy = column;
		dateBucket = undefined;
		rv.query = '';
	}

	/**
	 * Tells whether a column's numbers are amounts a histogram, a scatter or a conversion takes. Not
	 * in a comparison: its column holds unrelated fields' values.
	 */
	function chartsNumbers(column: ColumnKey) {
		return !pivot && cm.numeric[cm.columns.indexOf(column)];
	}

	/**
	 * Lists the menu's sections about one column: actions, sort, color, dates, conversion, totals. A
	 * column counted `unique` (every value filled, no two the same) has no Group, each group one row,
	 * unless it holds dates, which group by a period. It has no counting total either: that gives
	 * the rows. An identifier's has no Histogram or scatter: its numbers are names, not amounts.
	 */
	function columnSections(
		column: ColumnKey,
		kind: FieldKind | undefined,
		unique: boolean
	): MenuItem[] {
		const uniqueId = unique && kind === 'id';
		const isNumber = chartsNumbers(column);
		const columnActions = columnItem({
			filtered: filters.shown.has(column),
			// Opens where the menu was; the menu closes on click.
			filter: menu?.fromFilter
				? undefined
				: () => menu && filters.open(column, menu.x, menu.y),
			// Dates group by a period (a month, a quarter): unique ones group too.
			group:
				groupable && (!unique || isDateColumn(column))
					? () => groupOn(column)
					: undefined,
			expand: expandAll(column),
			histogram:
				isNumber && !uniqueId ? charts.histogramMenu(column) : undefined,
			graph: pivot ? undefined : charts.graphMenu(column),
			scatter: isNumber && !uniqueId ? charts.scatterMenu(column) : undefined,
			split:
				onsplit && !pivot && holdsObjectLists(column)
					? () => onsplit(column)
					: undefined,
			remove: cm.userProjections.includes(column)
				? () => cm.removeProjection(column)
				: undefined
		});
		const items: MenuItem[] = [
			...(columnActions ? [columnActions] : []),
			sortItem({
				dir: rv.sortKeys.find((k) => k.column === column)?.dir,
				sortedBy: rv.activeSort && labelOf(rv.activeSort.column),
				sort: (dir) => (dir ? setSort(column, dir) : setSort(undefined)),
				thenBy:
					rv.activeSort && !rv.sortKeys.some((k) => k.column === column)
						? () => rv.addSort(column)
						: undefined
			})
		];
		if (
			cm.rateField
			&& column !== cm.rateField
			&& !cm.convertedFrom.has(column)
			&& isNumber
		) {
			const current = conversionOf(column);
			items.push(
				...convertItems({
					to: baseCurrency(cm.rows, cm.rateField),
					rateLabel: labelOf(cm.rateField),
					current,
					viaRate: current?.rate === cm.rateField,
					rate: cm.rateField,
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
				unique
			})
		);
		return items;
	}

	/** Holds the scroll box's inner width, scrollbar excluded: an open detail row fills exactly this. */
	let boxWidth = $state(0);
	/** Holds the height of the page controls under the table, 0 when there are none: the box leaves room for them. */
	let pagerRowHeight = $state(0);
	const small = $derived(cm.rows.length <= SMALL_TABLE);
	/** A list of bare values has no field that names its rows, so show the index. */
	const showIndex = $derived(
		cm.columns.length === 1 && cm.columns[0] === VALUE_COLUMN
	);
	/** Counts the cards side by side, as the `cardsPerRow` option says: one unless cards are on. */
	const cardsPerRow = $derived(
		cm.cards ? (cm.userCardsPerRow ?? fieldOptions?.cardsPerRow ?? 1) : 1
	);
	// Picked above its code: back in that mode.
	untrack(() => {
		if (startCards === undefined) return;
		if (startCards !== cm.cards) cm.setCards(startCards);
		onstarted?.();
	});
	/**
	 * Tells whether a card's field shows a structure, which goes under its label: an object or list, or
	 * a string that reads as one (JSON, JSON cut short, base64 JSON, a token), unless the options ask for text.
	 */
	const isStructure = (v: unknown, c: ColumnKey) =>
		!isPrimitive(v)
		|| (typeof v === 'string'
			&& cm.columnOptions.get(c)?.format !== 'text'
			&& (nestedJson(v) !== undefined || !!encodedKind(v)));
	/** Holds a note the block around offers this table's toolbar (see toolbar-note): a document-level one's only. */
	const note = untrack(() =>
		depth === 0 && !nested ? toolbarNote() : undefined
	);
	/** Holds the host's layout buttons, for the document's top table alone (RenderSettings.tableTools). */
	const hostTools = $derived(depth === 0 && !nested ? s.tableTools : undefined);
	/** Tells whether rows, cards and code are offered: not for a comparison, nor a list of bare values, nor where the host lays it out. */
	const hasModes = $derived(!pivot && cm.available.length > 1 && !hostTools);

	/**
	 * Finds the column a tree's treemap sizes its rectangles by: one the table sums, the `measure`
	 * option's if it names one, else the first. None for a comparison, nor a table that sums nothing.
	 */
	const treeMeasure = $derived.by(() => {
		if (!rv.tree || pivot) return undefined;
		const summed = cm.columns.filter((c) => cm.aggregateOf(c) === 'sum');
		const measure = fieldOptions?.measure;
		// A measure of one currency's amounts names its column: the treemap sizes by it.
		const column = measure && measureParts(measure).column;
		const fromOptions = summed.find((c) => c === column);
		return fromOptions ?? summed[0];
	});
	/** Shows the tree as a treemap above the table: from the toolbar, or opened by `chart: "treemap"`. */
	let treemapOn = $state(untrack(() => fieldOptions?.chart === 'treemap'));
	/** Turns the tree into the treemap's cells: a row by its amount, a group by its rows' sum. */
	const treeCells = $derived.by((): TreemapNode[] | undefined => {
		const c = treeMeasure;
		if (!treemapOn || !rv.tree || !c) return undefined;
		const own = cm.columnOptions.get(c);
		const text = (n: number, cells?: Record<string, unknown>) =>
			formatValue(c, n, cells, s.format, own).text;
		/** Names a cell by its segments; a group's own row has none, and goes by its tree column's value. */
		const named = (n: TreeNode) => {
			if (n.label.length || n.kind !== 'leaf' || !treeSource)
				return n.label.join(' › ');
			const v = n.row.cells[treeSource.column];
			return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
		};
		const node = (n: TreeNode): TreemapNode => {
			if (n.kind === 'leaf') {
				const v = amountOf(n.row.cells[c]) ?? 0;
				return {
					label: named(n),
					value: v,
					display: text(v, n.row.cells)
				};
			}
			const children = n.children.map(node);
			const sum = Number(exactSum(children.map((k) => k.value)));
			return {
				label: named(n),
				value: sum,
				display: text(sum),
				children
			};
		};
		return rv.tree.map(node);
	});
	/** Switches between rows, cards and code, from the toolbar. */
	function setMode(mode: TableMode) {
		if (mode === 'code') oncode?.();
		else cm.setCards(mode === 'cards');
	}
	/** Holds the scrolling box around the table. */
	let box = $state<HTMLDivElement>();
	/** Holds the table itself: a grid, focused while selecting, so the keys reach it. */
	let grid = $state<HTMLTableElement>();
	/** Holds selection mode: a checkbox column, keyboard navigation, actions on the selection. */
	const sel = new RowSelection({
		rows: () => navRows,
		lineOf: (key) => lineIndex.get(key),
		pageSize: () => (windowed ? win.perScreen : rv.pageSize),
		showLine,
		box: () => grid,
		columns: () => cm.columns,
		revealColumn: (c) => inBackground(revealColumn(c))
	});
	/** Holds a row's id while selecting, for the grid to name its active row to a screen reader. */
	const gridId = $props.id();
	const rowId = (key: RowKey) => `${gridId}-${lineIndex.get(key)}`;
	/**
	 * Another page from the pager starts at its first row: clicked at the bottom of a page, the
	 * next one would show its own bottom. Scrolls only as far as it takes, the box first.
	 */
	async function toPage(p: number) {
		rv.page = p;
		await tick();
		if (!box) return;
		box.scrollTop = 0;
		box.querySelector('tbody .au-row')?.scrollIntoView({ block: 'nearest' });
	}
	/** Marks the table as shown over the whole window (see maximize.ts). */
	let maximized = $state(false);
	let block = $state<HTMLElement>();
	/** Remembers the page size before maximizing, given back on restore unless the user picked another. */
	let sizeBefore = $state<number>();
	const MAXIMIZED_PAGE = 100;
	/** Holds the page size the reader chose: maximizing's window of rows is for as long as it lasts, not a choice to keep. */
	const chosenPageSize = $derived(
		maximized && sizeBefore !== undefined && rv.pageSize === MAXIMIZED_PAGE
			? sizeBefore
			: rv.pageSize
	);
	function setMaximized(on: boolean) {
		if (on === maximized) return;
		maximized = on;
		if (on) {
			sizeBefore = rv.pageSize;
			// A window's worth of rows rather than the inline view's few.
			if (rv.pageSize < MAXIMIZED_PAGE) rv.pageSize = MAXIMIZED_PAGE;
		} else {
			if (sizeBefore !== undefined && rv.pageSize === MAXIMIZED_PAGE)
				rv.pageSize = sizeBefore;
			sizeBefore = undefined;
		}
		rv.page = 0;
	}
	/** Holds each row's open cell: several rows can be open at once, each showing one of its cells. */
	const expanded = new SvelteMap<RowKey, ColumnKey>();

	/**
	 * Every row of a small table is visible, so search and paging would be noise; but columns it
	 * hides need the columns button to say so.
	 */
	const toolbar = $derived(
		!small
			|| !!pivot
			|| filters.shown.size > 0
			|| sel.on
			|| maximized
			|| cm.hiddenCount > 0
	);

	/**
	 * Collects what the reader changed here against the options, as edits to them. Not a pivot's or a
	 * group's table, which are made from the data rather than read from it.
	 */
	const viewEdits = $derived.by((): AuiEdit[] =>
		!s.viewEdits || pivot || !groupable
			? []
			: tableViewEdits(s.auiOptions, path, fieldOptions, cm, {
					sort: rv.sort,
					groupBy,
					period: dateBucket,
					chart,
					split,
					measure: pieMeasure,
					scatter: charts.scatterOf,
					pageSize:
						chosenPageSize === rv.defaultPageSize() ? null : chosenPageSize,
					cardsPerRow: cm.userCardsPerRow === 1 ? null : cm.userCardsPerRow,
					filters: filters.all,
					notes: userNotes
				})
	);
	// Runs after the DOM update: the rows are on the page. What scripts and profiles wait for (`au:table`).
	$effect(() => {
		void rv.visible;
		performance.mark('au:table', {
			detail: { rows: cm.rows.length, nested }
		});
	});
	offerViewEdits(s, () => viewEdits);
	/** Finds the row's open column, if it is still shown and still holds something to open. */
	const openColumn = (row: Row): ColumnKey | undefined => {
		const c = expanded.get(row.key);
		return c !== undefined
			&& cm.columns.includes(c)
			&& isComplex(row.cells[c], c)
			? c
			: undefined;
	};
	const anyOpen = $derived(cm.rows.some((r) => openColumn(r) !== undefined));
	const numberColumns = $derived(cm.columns.filter((_, i) => cm.numeric[i]));
	const charts = new TableChartState({
		fieldOptions: () => fieldOptions,
		input: () => rowsProp,
		rows: () => cm.rows,
		filtered: () => rv.filtered,
		columns: () => cm.columns,
		numberColumns: () => numberColumns,
		kindOf: (c) => kindOf(c),
		labelOf: (c) => labelOf(c),
		optionsForColumn: (c) => cm.columnOptions.get(c),
		format: () => s.format,
		mixedMoney: (c) => mixedMoney(c)
	});

	/** OHLC bars get a chart above the table; the latest 2,000 are enough to read and to draw. */
	let candlesClosed = $state(false);
	const candles = $derived(candlesOf(cm.rows.slice(-2000), cm.columns));

	/**
	 * Sizes a comparison's key column as wide as its longest key, closed sections included (in rem, at
	 * the key's monospace size, its indent and padding added): opening a section then can't
	 * reflow the table, and the columns compared share the rest equally.
	 */
	const keyColumnRem = $derived.by(() => {
		if (!pivot || !cm.columns.includes(KEY_COLUMN)) return undefined;
		let widest = 0;
		const measure = (chars: number, indent: number) =>
			(widest = Math.max(widest, indent + chars * 0.5));
		if (rv.tree) {
			const walk = (nodes: TreeNode[]) => {
				for (const n of nodes)
					if (n.kind === 'leaf')
						measure(n.label.join(' › ').length, 2.625 + n.depth * 1.25);
					else walk(n.children);
			};
			walk(rv.tree);
		} else for (const r of cm.rows) measure(String(r.key).length, 1.5);
		return widest;
	});
	/** Builds the tooltip on hover over a group's line: what each column compared says of that part of the keys. */
	function groupNote(g: TreeGroup): string | undefined {
		const at = groupSegments(g);
		return joinNotes(
			cm.columns
				.filter(isComparedColumn)
				.map((c) => [c, keyNoteAt(s, path)(c, at)])
		);
	}
	/** A top-level pivot is the whole document: it takes the pane's full width and height. */
	const fill = $derived(!!pivot && depth === 0);

	let searchOpen = $state(false);
	/**
	 * Holds where the page controls go: where the table's `pager` option says, else where the reader
	 * wants them. Without a toolbar (a small table) or with the search covering it, the controls sit
	 * below whatever the pick, so no table is left unpageable. An unpaged table (`pager: none`) has none.
	 */
	const pagerAt = $derived(fieldOptions?.pager ?? s.paging?.controls ?? 'both');
	const pagerAbove = $derived(pagerAt !== 'bottom' && !rv.unpaged);
	const pagerBelow = $derived(
		!rv.unpaged && (pagerAt !== 'top' || !toolbar || searchOpen)
	);
	/** Below-only shows the rows and the page size of a one-page table too, where above-and-below needn't. */
	const pagerAlways = $derived(pagerAt === 'bottom' && toolbar);
	let searchInput = $state<HTMLInputElement>();
	function closeSearch() {
		rv.query = '';
		searchOpen = false;
		rv.page = 0;
	}

	/** Tells whether any cell (in the first rows) opens a detail row. */
	const expandable = $derived(
		cm.rows
			.slice(0, 100)
			.some((r) => cm.columns.some((c) => isComplex(r.cells[c], c)))
	);

	const refTarget = (v: unknown, c: ColumnKey) =>
		cellRef(v, c, s.root, s.ids, s.format.locale, s.localFile);

	/** Tells whether a diff's row has a changed cell: it has a value from before. */
	const wasIn = (row: Row, c: ColumnKey) =>
		!!previous?.get(row.key) && Object.hasOwn(previous.get(row.key)!, c);
	/** Writes the value from before, as the column shows values; a missing one as a dash. */
	const wasText = (row: Row, c: ColumnKey) =>
		otherText(c, previous!.get(row.key)![c], previous!.get(row.key)!);

	/** Writes a value a cell is set against, as the column shows values; a missing one as a dash. */
	function otherText(c: ColumnKey, v: unknown, cells: Row['cells']): string {
		if (v === undefined || v === null) return '—';
		return isPrimitive(v)
			? cm.formatted(c, v, cells).text
			: summarize(v, undefined, s.format.locale);
	}

	/** Says why a cell changed as expected: its reason, or that it was expected. */
	const expectedTitle = (note: string | undefined) =>
		note ? t('compare.expectedTitle', { note }) : t('compare.expectedPlain');

	/** Says what a cell a rule let pass differs from; none for a cell no rule let pass. */
	function passedTitle(row: Row, c: ColumnKey): string | undefined {
		const other = passed?.get(row.key);
		if (!other || !Object.hasOwn(other, c)) return undefined;
		return t('compare.passedTitle', {
			other: otherText(c, other[c], row.cells)
		});
	}

	const deltaOf = (row: Row, c: ColumnKey) =>
		signed(c, previous?.get(row.key)?.[c], row.cells[c], row.cells);

	/** Says why a column isn't in the data as such: converted, calculated, or pulled up from inside a field. */
	function derivedNote(c: ColumnKey): string | undefined {
		if (cm.convertedFrom.has(c))
			return t('table.convertedHere', {
				source: labelOf(cm.convertedFrom.get(c) as ColumnKey)
			});
		if (calculated?.includes(c)) return t('table.calculatedHere');
		if (!cm.projections.includes(c)) return undefined;
		return listProjection(c) || timeProjection(c)
			? t('table.calculatedHere')
			: t('table.pulledUpHere');
	}

	const cellPath = (row: Row, c: ColumnKey) =>
		placeOf?.(row.key, c) ?? cellPathIn(path, row.key, c);

	/** Tells whether a column holds lists of objects, which "Split into rows" makes rows of. */
	const holdsObjectLists = (c: ColumnKey) =>
		cm.rows.some((r) => {
			const v = r.cells[c];
			return Array.isArray(v) && v.some(isPlainObject);
		});

	/**
	 * Names the form a schema's `oneOf` says a cell's object takes, before its summary; the tabs
	 * for all of them show when it opens.
	 */
	function formOf(row: Row, c: ColumnKey, summary: string): string | undefined {
		if (pivot) return undefined;
		const p = cellPath(row, c);
		const v = variantAt(s, p);
		const i = v && openBranch(v);
		if (i === undefined) return undefined;
		const name = branchNames(s, p, v!.branches)[i];
		// `bank_transfer` already says Bank transfer.
		const bare = (text: string) =>
			text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
		return bare(summary).startsWith(bare(name)) ? undefined : name;
	}

	/** Tells whether text is too big for its column (see opensBelow): a glimpse in the cell, all of it below. */
	function longText(v: unknown, column: ColumnKey): v is string {
		return (
			typeof v === 'string'
			&& v.length >= LONG_TEXT
			&& opensBelow(cm.formatted(column, v))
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
	 * Opens every row's cell of a column of objects or lists at once or, when all are open,
	 * closes them. Undefined for a column with nothing to open, and in a comparison, where a row
	 * opens whole.
	 */
	function expandAll(column: ColumnKey) {
		if (pivot) return undefined;
		const openable = cm.rows.filter((r) => isComplex(r.cells[column], column));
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

	/** Tells whether the cell shows open in the row below; a pivot's row opens whole. */
	const cellOpen = (row: Row, column: ColumnKey) =>
		expanded.has(row.key) && (!!pivot || expanded.get(row.key) === column);

	/** Opens the cell, or closes it when open; other rows stay as they are. */
	function toggle(row: Row, column: ColumnKey) {
		if (cellOpen(row, column)) expanded.delete(row.key);
		else expanded.set(row.key, column);
	}

	const primitiveKey = (row: Row, c: ColumnKey) => formatKey(pivot, row.key, c);
	/** Finds the field of a cell's object that is the image it wraps (`imageField`). */
	const imageIn = (v: unknown, row: Row, c: ColumnKey) =>
		imageField(v, primitiveKey(row, c));

	/** Tells what a data cell shows, in the order the cell checks: the first that holds. */
	function cellShows(line: TreeNode & { kind: 'leaf' }, c: ColumnKey) {
		const row = line.row;
		const v = row.cells[c];
		if (rv.treeOn && c === KEY_COLUMN) return { as: 'treeKey' } as const;
		if (v === undefined)
			return pivot && isComparedColumn(c)
				? ({ as: 'missing' } as const)
				: ({ as: 'absent' } as const);
		if (typeof v === 'object' && v !== null && Object.keys(v).length === 0)
			return { as: 'empty' } as const;
		if (isSeries(v)) return { as: 'series', values: v } as const;
		const ref = refTarget(v, c);
		if (ref) return { as: 'ref', ref } as const;
		if (longText(v, c)) return { as: 'long', text: v } as const;
		if (isComplex(v, c)) {
			const image = imageIn(v, row, c);
			return image
				? ({ as: 'image', image } as const)
				: ({ as: 'complex' } as const);
		}
		const list = listShown(row, c);
		if (list !== undefined) return { as: 'list', list } as const;
		return isPrimitive(v)
			? ({ as: 'primitive' } as const)
			: ({ as: 'value' } as const);
	}

	/**
	 * Works out what a data cell shows and how, in one pass. One derived per cell reads each signal the
	 * table shares (the column options, the strip, the document, the path) once: a derived per attribute
	 * subscribed every cell to each several times, and a page turn removed each subscription with a
	 * scan of every cell's (see `Strip`'s note on measuring).
	 */
	function cellFacts(
		line: TreeNode & { kind: 'leaf' },
		c: ColumnKey,
		i: number
	) {
		const row = line.row;
		const v = row.cells[c];
		const pos = colorPosition(v, i);
		const at = pivot ? undefined : cellPath(row, c);
		const was = wasIn(row, c);
		const expectedHere = expected?.get(row.key);
		const isExpected = !!expectedHere && Object.hasOwn(expectedHere, c);
		const diff =
			!isExpected
			&& ((pivot !== 'missing' && rv.diffs?.get(row.key)?.has(c)) || was);
		return {
			v,
			pos,
			pins: pins.attrs(c),
			invalid: at && invalidTitle(s, at),
			keyMark: at ? keyMarkAt(s, at) : undefined,
			dataPath: at && pathAttr(s, at),
			scaleBg: cellScale(c, v, pos, cm.colorRanges[i]),
			scaled: !!scaleOf(c) && pos !== undefined,
			layout: cellLayout(cm.numeric[i], v),
			treeIndent:
				c === rv.treeColumn
					? `${0.75 + line.depth * 1.25 + 1.125}rem`
					: undefined,
			shown:
				c === rv.treeColumn
					? { text: line.label.join(' › '), title: undefined }
					: cellText?.(row, c),
			diff,
			was,
			passed: diff ? undefined : passedTitle(row, c),
			note: noteText(row, c),
			expected: isExpected ? expectedTitle(expectedHere?.[c]) : undefined,
			key: primitiveKey(row, c),
			parent: parentOf(row, c),
			path: [...path, row.key, c],
			fieldOptions: cm.columnOptions.get(c),
			delta: deltaOf(row, c),
			shows: cellShows(line, c)
		};
	}

	const layoutWidth = $derived.by(() => {
		// A detail row is laid out at the full width: a table that can open one takes it from
		// the start, so opening doesn't make it jump.
		// Maximized, a table keeps its width (see `centered`): stretched over a wide window, its
		// columns drift apart and a row is hard to follow across.
		if (fill || expandable || anyOpen || cm.cards) return 'full';
		return small ? 'fit' : 'fit roomy';
	});

	/** Turns the given rows into CSV; by default every row matching the search, in the current sort. */
	const csvText = (of: Row[] = rv.sorted) => toCsv(cm.columns, cm.headers, of);

	function downloadCsv(of: Row[] = rv.sorted) {
		downloadCsvFile('table.csv', csvText(of));
	}

	/** Lists the columns copying takes while picking: the picked ones as shown, else every one shown. */
	const pickedColumns = $derived.by(() => {
		const columns = sel.columns.size
			? cm.columns.filter((c) => sel.columns.has(c))
			: cm.columns;
		return {
			columns,
			headers: columns.map((c) => cm.headers[cm.columns.indexOf(c)])
		};
	});
	/** Lists the rows copying takes while picking: the picked ones, else, with columns picked, every match. */
	const pickedRows = $derived(
		sel.rows.length || !sel.columns.size ? sel.rows : rv.sorted
	);
	const pickedCsv = () =>
		toCsv(pickedColumns.columns, pickedColumns.headers, pickedRows);

	/**
	 * Sums up the picked cells, as a spreadsheet's status bar does: how many hold a value, and, when the
	 * block holds one column of amounts, their sum, average, lowest and highest, written as that column
	 * writes its totals. Amounts of several columns don't add up to anything, so they get the count
	 * alone. Undefined while nothing is picked.
	 */
	const pickFigures = $derived.by(() => {
		if (!sel.rows.length && !sel.columns.size) return undefined;
		const rows = pickedRows;
		const { columns } = pickedColumns;
		let cells = 0;
		for (const r of rows)
			for (const c of columns) if (!isEmpty(r.cells[c])) cells++;
		const measures = columns.filter((c) => kindOf(c) === 'measure');
		if (measures.length !== 1 || !cells) return { cells, figures: [] };
		const [c] = measures;
		const shared = commonFields(rows);
		let mixed = false;
		const figures = (['sum', 'avg', 'min', 'max'] as const).flatMap((fn) => {
			const v = aggregate(rows, c, fn);
			if (v === undefined) return [];
			const total = totalText(
				c,
				fn,
				v,
				rows,
				shared,
				s.format,
				cm.columnOptions.get(c)
			);
			mixed ||= !!total.mixed;
			return [{ label: aggLabel(fn, c), text: total.text }];
		});
		return { cells, figures, mixed };
	});

	/** Lists the rows a copy takes: the picked ones, else the keyboard's row. */
	const copyRows = () =>
		pickedRows.length
			? pickedRows
			: [sel.activeRow].filter((r): r is Row => !!r);

	/** Lists the picked rows' cells in the picked columns as they show, for an HTML or Markdown table. */
	function shownCells(of: Row[]): ShownCell[][] {
		const { columns } = pickedColumns;
		const numeric = columns.map((c) => cm.numeric[cm.columns.indexOf(c)]);
		return of.map((r) =>
			columns.map((c, i) => {
				const v = r.cells[c];
				if (isEmpty(v)) return { text: '', numeric: !!numeric[i] };
				const f = cm.formatted(c, v, r.cells);
				const value = spreadsheetValueOf(v, f);
				return {
					text: f.text,
					numeric: !!numeric[i],
					value,
					// A number shows in the spreadsheet as it shows here: decimals, currency.
					format:
						typeof value === 'number'
							? numberFormatOf(f.text, value, s.format.locale)
							: undefined
				};
			})
		);
	}

	/**
	 * Gives the value a spreadsheet should hold for a cell rather than its text: its moment, true or
	 * false, or its number (an amount of money's amount). Digits written as text (a ZIP code, an id
	 * with leading zeros) stay text.
	 */
	function spreadsheetValueOf(v: unknown, f: Formatted): ShownCell['value'] {
		if (f.moment) return f.moment;
		if (typeof f.bool === 'boolean') return f.bool;
		if (typeof v === 'number') return v;
		return moneyOf(v)?.amount;
	}

	/**
	 * Gives what a plain copy of `of` holds: an HTML table of the cells as they show, for apps that
	 * paste tables, and TSV of the raw values, which spreadsheets and plain text take.
	 */
	const copied = (of: Row[]): Copied => ({
		text: toTsv(pickedColumns.columns, pickedColumns.headers, of),
		html: toHtmlTable(pickedColumns.headers, shownCells(of))
	});

	/** Copies the picked block (or the keyboard's row) on Ctrl+C; text selected with the mouse copies as usual. */
	function onTableCopy(e: ClipboardEvent) {
		if (getSelection()?.toString()) return;
		const of = copyRows();
		if (of.length) fillCopy(e, copied(of));
	}

	/** Lists the Copy as… menu: the formats to copy the picked block in, each as plain text. */
	function copyAsItems(): MenuItem[] {
		const of = copyRows();
		const { columns, headers } = pickedColumns;
		const copy = (text: () => string) => () => {
			copyText(text(), box);
		};
		return numbered([
			{ heading: t('table.copyAs') },
			{
				label: t('table.copyTable'),
				shortcut: 'Ctrl+C',
				onclick: () => {
					copyFormats(copied(of), box);
				}
			},
			{ separator: true },
			{ label: 'CSV', onclick: copy(() => toCsv(columns, headers, of)) },
			{ label: 'TSV', onclick: copy(() => toTsv(columns, headers, of)) },
			{
				label: 'Markdown',
				onclick: copy(() => toMarkdownTable(headers, shownCells(of)))
			},
			{
				label: 'JSON',
				onclick: copy(() =>
					stringify(
						of.map((r) =>
							Object.fromEntries(columns.map((c) => [c, r.cells[c] ?? null]))
						),
						2
					)
				)
			},
			{
				label: 'HTML',
				onclick: copy(() => toHtmlTable(headers, shownCells(of)))
			}
		]);
	}

	/** Opens Copy as… at the keyboard's cell, else at the top of the table: Ctrl+Shift+C. */
	function openCopyAs(at?: Element) {
		const anchor =
			at
			?? grid?.querySelector('.au-active-cell')
			?? grid?.querySelector('.au-active')
			?? grid;
		const r = anchor?.getBoundingClientRect();
		if (r) menu = { x: r.left, y: r.bottom, copyAs: true };
	}

	const pins = new PinOffsets(
		() => {
			void cm.columns;
			void sel.on;
			return cm.pinnedStartCount + cm.pinnedEndCount > 0;
		},
		() => ({
			last: cm.pinnedStartCount
				? cm.columns[cm.pinnedStartCount - 1]
				: undefined,
			firstEnd: cm.pinnedEndCount
				? cm.columns[cm.columns.length - cm.details.length - cm.pinnedEndCount]
				: undefined
		})
	);
	const pinStart = (k: ColumnKey) => pins.start(k);
	const pinEnd = (k: ColumnKey) => pins.end(k);

	/** Gives a column's width in px: dragged to, else as the options set it; unset sizes to the content. */
	const sizedWidth = (c: ColumnKey) =>
		userWidths.has(c)
			? (userWidths.get(c) ?? undefined)
			: cm.columnOptions.get(c)?.width;
	const widthOf = (c: ColumnKey) => {
		const w = sizedWidth(c);
		return w === undefined ? undefined : `${w}px`;
	};
	/** Holds the column whose edge is being dragged. */
	let resizing = $state<ColumnKey>();
	/** The column follows the pointer from the width it had when the drag began. */
	function startResize(e: PointerEvent, c: ColumnKey) {
		if (e.button !== 0) return;
		e.preventDefault();
		const th = (e.currentTarget as HTMLElement).parentElement!;
		const from = th.getBoundingClientRect().width;
		// A column pinned at the end has its handle on its left side: dragging left widens it.
		const dir = pinSide(c) === 'end' ? -1 : 1;
		followPointer(
			e,
			(dx) =>
				userWidths.set(
					c,
					Math.max(MIN_COLUMN_WIDTH, Math.round(from + dir * dx))
				),
			() => (resizing = undefined)
		);
		resizing = c;
	}

	// A wide table renders the pinned columns and those near the view; spacers stand in for the
	// rest, so the scrollbar and the scroll position behave as if every column were there.
	const windowing = new WindowedColumns();
	/** Holds estimated widths by column, for columns not yet measured; only spacers use them. */
	// A cache, not state: nothing should re-run when it fills.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const estimated = new Map<string, number>();
	/** Gives a column's width: as sized by the user, else as measured once rendered, estimated before. */
	function columnWidth(i: number): number {
		const c = cm.columns[i];
		const measured = sizedWidth(c) ?? windowing.widths.get(c);
		if (measured !== undefined) return measured;
		let w = estimated.get(c);
		if (w === undefined) {
			const sample = untrack(() => cm.rows.slice(0, 50)).map((r) => r.cells[c]);
			estimated.set(c, (w = estimateWidth(cm.headers[i], sample)));
		}
		return w;
	}

	let lastStrip: Strip | undefined;
	/** Holds how many of a printed table's columns fit, when it is too wide for the page even scaled down. */
	let printCut = $state<{ shown: number; total: number }>();
	/**
	 * Lists the columns rows render, in one derived value. Column names, not objects, and no block per
	 * cell to tell a spacer from a column; and one value rather than a chain of them: a re-render
	 * that writes state walks everything derived from it, path by path, and a chain off `columns`
	 * made that walk take a second in nested tables. The same object comes back while the window
	 * stays put, so a scrolled frame doesn't make every row check its cells.
	 */
	const strip = $derived.by((): Strip => {
		// Detail columns come last in `columns` and render on a line of their own.
		const cells = cm.columns.slice(0, cm.columns.length - cm.details.length);
		// Printed: every column, or those that fit across the page, from the left.
		const cut = printing.on && printCut ? printCut.shown : cells.length;
		const next = columnStrip(
			cells.slice(0, cut),
			Math.min(cm.pinnedStartCount, cut),
			cut < cells.length ? 0 : cm.pinnedEndCount,
			columnWidth,
			() => ({ scrollLeft: windowing.scrollLeft, width: boxWidth || 1600 }),
			printing.on ? Infinity : undefined
		);
		return (lastStrip = sameStrip(lastStrip, next) ? lastStrip : next);
	});

	/** Limits how far a printed table is scaled down to the page: not below this. */
	const MIN_PRINT_SCALE = 0.6;
	$effect(() =>
		onPrint(() => {
			const table = box?.querySelector('table');
			if (!box || !table) return;
			const width = table.scrollWidth;
			if (width <= PORTRAIT_PX) return;
			printing.landscape = true;
			const scale = Math.min(
				1,
				Math.max(MIN_PRINT_SCALE, LANDSCAPE_PX / width)
			);
			box.style.zoom = String(scale);
			if (width * scale <= LANDSCAPE_PX) return;
			const left = table.getBoundingClientRect().left;
			const heads = [...table.querySelectorAll('thead th[data-key]')];
			const shown = heads.filter(
				(th) =>
					(th.getBoundingClientRect().right - left) * scale <= LANDSCAPE_PX
			).length;
			printCut = { shown: Math.max(1, shown), total: heads.length };
		})
	);
	$effect(() => {
		if (printing.on) return;
		printCut = undefined;
		if (box) box.style.zoom = '';
	});
	$effect(() => {
		if (!strip.windowed) return;
		void boxWidth;
		untrack(() => windowing.measure(pins.headRow));
	});
	/** A wide table keeps its measured widths: columns out of view render as spacers. */
	const fixedWidths = $derived(keyColumnRem !== undefined && !strip.windowed);
	/**
	 * Keeps a comparison no narrower than 10rem per column compared: on a phone the table scrolls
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
	/** Counts the cells in a row: what a full-width cell spans. */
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
	 * A heading keeps the width it was sized to as its minimum too: a width alone lets the table
	 * squeeze it to fit the box. In a wide table, a rendered heading keeps its measured width.
	 */
	const minWidth = (c: ColumnKey) => {
		const w =
			sizedWidth(c) ?? (strip.windowed ? windowing.widths.get(c) : undefined);
		return w === undefined ? undefined : `${w}px`;
	};

	/** Holds the table's body: an unpaged table's window measures where it sits. */
	let body = $state<HTMLTableSectionElement>();
	/** Holds which lines an unpaged table draws: those on screen (`pager: none`). */
	const win = new RowWindow(() => rv.visible.length);
	/** Says the table draws only the lines on screen: unpaged, and not printing, which needs every row. */
	const windowed = $derived(rv.unpaged && !printing.on);
	/** Lists the lines drawn: a page, or an unpaged table's window. */
	const drawn = $derived(windowed ? win.slice(rv.visible) : rv.visible);
	$effect(() => {
		if (!windowed || !body) return;
		return win.attach(body);
	});
	// Lines opened, closed, filtered or sorted: the window works out again what is on screen.
	$effect(() => {
		void rv.visible;
		if (windowed) untrack(() => win.update());
	});
	/** Names a line for an unpaged table's window: a group by its id, a row by its key. */
	const lineKey = (line: TreeNode) =>
		line.kind === 'group' ? `g:${line.id}` : `r:${String(line.row.key)}`;
	/** Brings line `line` into view: its page, or where an unpaged table's window draws it. */
	function showLine(line: number) {
		if (windowed) win.show(line);
		else rv.page = Math.floor(line / rv.pageSize);
	}

	/** Lists rows in screen order over all pages; in a pivot tree, the visible leaves. */
	const navRows = $derived(
		rv.lines.flatMap((l) => (l.kind === 'leaf' ? [l.row] : []))
	);
	const lineIndex = $derived(
		new Map(
			rv.lines.flatMap((l, i) => (l.kind === 'leaf' ? [[l.row.key, i]] : []))
		)
	);

	// A path to reveal through one of these rows: open the tree's groups above it, page to it, and open
	// the cell it goes into.
	$effect(() => {
		const rest = revealBelow(s.reveal, path);
		if (!rest?.length || pivot) return;
		untrack(() => {
			const row = cm.rows.find((r) => String(r.key) === String(rest[0]));
			if (row && !lineIndex.has(row.key)) rv.openTo(row.key);
			const line = row && lineIndex.get(row.key);
			if (!row || line === undefined) return;
			showLine(line);
			const c = cm.columns.find((c) => String(c) === String(rest[1]));
			if (c !== undefined && rest.length > 2 && isComplex(row.cells[c], c))
				expanded.set(row.key, c);
		});
	});

	/** Marks that the table itself has focus, not picking: its arrows move a cursor row (browseKey). */
	let browsing = $state(false);
	/** Tells whether a row is the cursor's: while picking rows, or while the table has focus. */
	const cursorOn = $derived(sel.on || browsing);

	/** Moves the cursor row without picking: arrows, the page keys, Home and End. */
	function browseKey(e: KeyboardEvent): boolean {
		if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
		switch (e.key) {
			case 'ArrowDown':
				sel.step(1);
				return true;
			case 'ArrowUp':
				sel.step(-1);
				return true;
			case 'PageDown':
			case 'PageUp':
			case 'Home':
			case 'End':
				sel.jump(e.key);
				return true;
		}
		return false;
	}

	/**
	 * Reads selection keys first (see RowSelection.handleKey), or, not picking, the cursor's keys on the
	 * table itself (browseKey); then the table's own.
	 */
	function onBoxKey(e: KeyboardEvent) {
		if ((e.target as Element).closest('input, select, textarea')) return;
		if (!sel.on) {
			// A key on a link or button in a row is that line's (treeKey).
			if (e.target !== grid) return;
			if (browseKey(e)) {
				e.preventDefault();
				return;
			}
		} else if (sel.handleKey(e)) {
			e.preventDefault();
			return;
		}
		// The host's keys: on the picked rows together, else on the active row.
		if (
			sel.rows.length
				? runKey(e, pickedOn(sel.rows))
				: sel.activeRow
					&& runKey(e, commandsOn(sel.activeRow.key), editOn(sel.activeRow.key))
		)
			return;
		// On a focused button inside a cell, Enter presses the button.
		const onControl = e.target !== grid;
		const row = sel.activeRow;
		switch (e.key) {
			case 'Escape':
				// A block a drag picked, outside selection mode; in it, Escape is the selection's.
				if (!sel.selected.size && !sel.columns.size) return;
				sel.clear();
				break;
			case 'Enter': {
				if (onControl || !row) return;
				const c = cm.columns.find((c) => isComplex(row.cells[c], c));
				if (c) toggle(row, c);
				break;
			}
			case 'c':
			case 'C':
				// Ctrl+C itself copies through the copy event (onTableCopy); with Shift, it asks how.
				if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || !copyRows().length)
					return;
				openCopyAs();
				break;
			case 'f':
				if (e.ctrlKey || e.metaKey || e.altKey) return;
				searchOpen = true;
				// Already open (with a query kept): back into it.
				inBackground(tick().then(() => searchInput?.focus()));
				break;
			default:
				if (/^[1-9]$/.test(e.key) && !(e.ctrlKey || e.metaKey || e.altKey)) {
					const c = cm.columns[Number(e.key) - 1];
					if (!c) return;
					inBackground(headerMenu(c));
					break;
				}
				return;
		}
		e.preventDefault();
	}

	/** Returns focus to the rows after a popup or the search closes, so the keys keep working. */
	function refocus() {
		if (sel.on) sel.focus();
	}

	/** Opens the filter popup under the button or chip that opens it. */
	function openFilterUnder(e: MouseEvent, column: ColumnKey) {
		const { x, y } = below(e.currentTarget as Element);
		filters.open(column, x, y);
	}

	/**
	 * Shows the strips under the headings where there are rows enough for a shape to tell anything. A
	 * pivot has none: its rows are fields and its columns sides of a comparison, so a column holds
	 * values of unrelated fields that no share or spread compares.
	 */
	const stripsShown = $derived(!pivot && cm.rows.length >= STRIP_MIN_ROWS);

	/** Writes a strip bar's edge: an amount as shown in its column, a time as its day. */
	function stripEdge(c: ColumnKey, n: number, dates: boolean): string {
		if (!dates) return cm.formatted(c, n).text;
		return bucketLabel(edgeDay(n), 'day', s.format.locale);
	}

	/**
	 * Filters to what was clicked in a heading's strip: a value, or a bar's span. Clicking what the
	 * column is already filtered to clears it; the folded rest opens the filter menu.
	 */
	function pickFromStrip(c: ColumnKey, p: StripPick) {
		const current = filters.active.get(c);
		let next: ColumnFilter;
		if (p.kind === 'rest') {
			const th = box?.querySelector(`th[data-key="${CSS.escape(c)}"]`);
			if (!th) return;
			const { x, y } = below(th);
			filters.open(c, x, y);
			return;
		} else if (p.kind === 'share') {
			next = { kind: 'values', keep: new Set([p.key]) };
		} else if (p.dates) {
			next = { kind: 'dates', from: edgeDay(p.from), to: edgeDay(p.to - 1) };
		} else
			next = { kind: 'range', min: p.from, max: p.discrete ? p.to - 1 : p.to };
		filters.set(c, sameFilter(current, next) ? undefined : next);
		rv.page = 0;
	}

	function removeFilter(column: ColumnKey) {
		filters.set(column, undefined);
		rv.page = 0;
	}

	/** Removes every filter that narrows the rows: the empty table's Clear filters. */
	function clearFilters() {
		for (const c of [...filters.shown.keys()]) filters.set(c, undefined);
		rv.page = 0;
	}

	function filterFooter(column: ColumnKey) {
		const kind = cm.fieldKindOf(column);
		const unique = uniqueAmong(cm.rows, column) === 'all';
		const uniqueId = unique && kind === 'id';
		const isNumber = chartsNumbers(column);
		const chart =
			isNumber && !uniqueId ? charts.histogramMenu(column) : undefined;
		const aggCurrent = aggregateOf(column);
		const aggOptions = aggregatesFor(kindOf(column)).filter(
			(a) => !(unique && (a === 'count' || a === 'distinct'))
		);
		const defaultAgg = aggOptions.includes('sum') ? 'sum' : aggOptions[0];
		return {
			ongroup:
				groupable && (!unique || isDateColumn(column))
					? () => groupOn(column)
					: undefined,
			ontotal:
				aggCurrent || defaultAgg
					? {
							on: !!aggCurrent,
							toggle: () =>
								userAggregates.set(column, aggCurrent ? null : defaultAgg)
						}
					: undefined,
			onchart: chart && { on: chart.shown, toggle: chart.toggle },
			onmore: (mx: number, my: number) => {
				menu = { x: mx, y: my, column, fromFilter: true };
			}
		};
	}

	/**
	 * Scrolls the column's heading into view and returns it. A wide table renders a window of its
	 * columns: one outside it is scrolled to first, then found once it renders.
	 */
	async function revealColumn(column: ColumnKey) {
		const find = () =>
			box?.querySelector(`th[data-key="${CSS.escape(column)}"]`);
		let th = find();
		if (!th && strip.windowed && box) {
			const i = cm.columns.indexOf(column);
			let x = 0;
			for (let j = cm.pinnedStartCount; j < i; j++) x += columnWidth(j);
			box.scrollLeft = x;
			windowing.scrollLeft = box.scrollLeft;
			await tick();
			th = find();
		}
		th?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		return th ?? undefined;
	}

	/** Opens the column's menu under its heading as a right-click there would. */
	async function headerMenu(column: ColumnKey) {
		const th = await revealColumn(column);
		if (!th) return;
		const r = th.getBoundingClientRect();
		menu = {
			x: r.left,
			y: r.bottom,
			column
		};
	}
</script>

{#snippet pager()}
	<Pager
		current={rv.current}
		pageCount={rv.pageCount}
		rangeText={rv.rangeText}
		lineCount={rv.lines.length}
		pageSizes={rv.pageSizes}
		bind:pageSize={rv.pageSize}
		selecting={sel.on}
		canJump={navRows.length > 0}
		onpage={startInBackground(toPage)}
		onjump={(key) => {
			sel.jump(key);
			sel.focus();
		}}
	/>
{/snippet}

<svelte:window
	onkeydown={(e) => {
		// Not while a menu or a column's filter is open: Esc closes that first.
		if (maximized && !menu && !filters.popup)
			restoreOnEscape(e, block, () => setMaximized(false));
		toggleOnShortcut(e, block, () => setMaximized(!maximized));
	}}
/>

<div
	bind:this={block}
	class="au-table-block table-block"
	use:maximize={maximized}
>
	{#if activeGroup}
		<GroupedTable
			group={activeGroup}
			rows={cm.rows}
			filtered={rv.filtered}
			columns={cm.columns}
			{aggregateOf}
			{aggLabel}
			{labelOf}
			{isDateColumn}
			optionsOf={(c) => cm.columnOptions.get(c)}
			{mixedMoney}
			overrides={groupOverrides}
			pageSize={fieldOptions?.pageSize}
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
	{:else if summarizing}
		<ColumnSummary
			rows={rv.filtered}
			columns={cm.columns}
			{labelOf}
			{kindOf}
			optionsOf={(c) => cm.columnOptions.get(c)}
			{path}
			{depth}
			{nested}
			onclose={() => (summarizing = false)}
		/>
	{:else}
		{#if candles && !candlesClosed}
			<CandleChart
				{candles}
				format={s.format}
				labelOf={(c) => labelOf(c as ColumnKey)}
				optionsOf={(c) => cm.columnOptions.get(c as ColumnKey)}
				onclose={() => (candlesClosed = true)}
			/>
		{/if}
		<TableCharts
			{charts}
			{labelOf}
		/>
		{#if treeCells && treeMeasure}
			<TreemapChart
				cells={treeCells}
				title={t('table.sumOf', { column: labelOf(treeMeasure) })}
				onclose={() => (treemapOn = false)}
			/>
		{/if}
		<!-- Sized to content up to the pane width: a full-width table strands narrow columns at the far
		     edge. Tiny tables stretch to the block's minimum so the toolbar lines up with them. -->
		<!-- centered: in the middle of the window when over it, this table maximized or the document
		     it is the whole of; a table further down a maximized document stays with its section. -->
		<div
			class="sized-to-table {layoutWidth}"
			class:centered={maximized || depth === 0}
		>
			<!-- Every row of a small table is visible, so search and paging would be noise.
			     CSV export lives in the right-click menu for all tables. -->
			{#if toolbar}
				<!-- contain: inline-size keeps the toolbar from widening the block; the table alone sets the width. -->
				<div
					class="au-table-toolbar toolbar"
					use:arrowsBetweenButtons
				>
					<!-- First, so they stay put whatever else the toolbar holds: the host lays the data out by them. -->
					{#if hostTools}{@render hostTools()}{/if}
					{#if searchOpen}
						<div class="search-field search">
							<IconSearch aria-hidden="true" />
							<!-- svelte-ignore a11y_autofocus -->
							<input
								type="search"
								bind:this={searchInput}
								placeholder={searchLabel}
								aria-label={searchLabel}
								bind:value={rv.query}
								oninput={() => (rv.page = 0)}
								onkeydown={(e) => {
									if (e.key === 'Escape') {
										closeSearch();
										refocus();
									} else if (e.key === 'Enter' || e.key === 'ArrowDown') {
										// Off to the matching rows, the search kept.
										e.preventDefault();
										rv.searchNow();
										refocus();
									}
								}}
								onblur={() => !rv.query && closeSearch()}
								autofocus
								class="search-input"
							/>
							<button
								class="close-search"
								onmousedown={(e) => e.preventDefault()}
								onclick={closeSearch}
								aria-label={t('table.closeSearch')}
							>
								<IconX aria-hidden="true" />
							</button>
						</div>
						<span
							class="matches readout"
							aria-live="polite"
							aria-busy={rv.searched.progress !== undefined}
						>
							{searchReadout}
						</span>
						{#if rv.searched.progress !== undefined}
							<button
								class="{BUTTON} stop-search"
								onclick={() => rv.stopSearch()}
								use:tooltip={t('find.stopTitle')}
							>
								{t('find.stop')}
							</button>
						{/if}
					{:else}
						<button
							class="{ICON_BUTTON} tool search-rows"
							onclick={() => (searchOpen = true)}
							aria-label={t('table.searchItems')}
							use:tooltip={t('table.searchItems')}
						>
							<IconSearch aria-hidden="true" />
						</button>
						<!-- One column (a list of values) has nothing to choose between. -->
						{#if cm.available.length > 1}
							<button
								class="{ICON_BUTTON} tool"
								onclick={(e) =>
									(menu = { ...below(e.currentTarget), columns: true })}
								aria-label={cm.hiddenCount
									? t('table.chooseColumnsWithHidden', {
											count: cm.hiddenCount,
											n: fmtCount(cm.hiddenCount)
										})
									: t('table.chooseColumns')}
								use:tooltip={hiddenTitle}
							>
								<IconColumns aria-hidden="true" />
								{#if cm.hiddenCount}
									<span class="hidden-count">
										{fmtCount(cm.hiddenCount)}
									</span>
								{/if}
							</button>
						{/if}
						{#if hasModes}{@render modes()}{/if}
						{@render moreButton('all')}
					{/if}
					{#if !searchOpen && pagerAbove}{@render pager()}{/if}
					{#if pivot}
						<button
							class="{BUTTON} differences"
							aria-pressed={rv.differencesOnly}
							disabled={rv.diffCount === 0 && !rv.differencesOnly}
							onclick={() => {
								rv.differencesOnly = !rv.differencesOnly;
								rv.page = 0;
							}}
						>
							{rv.diffToggleLabel}
						</button>
						{@render comparisonMenu?.()}
					{/if}
					{#if treeSource && cm.columns.includes(treeSource.column)}
						<button
							class="{BUTTON} tree-mode"
							onclick={() => {
								rv.treeMode = !rv.treeMode;
								rv.page = 0;
							}}
							use:tooltip={rv.treeMode
								? t('table.flatTitle')
								: t('table.treeModeTitle')}
						>
							{rv.treeMode ? t('table.flat') : t('table.tree')}
						</button>
						{#if rv.tree}
							<!-- The top level has no line to right-click: the whole tree opens and closes here. -->
							<button
								class="{ICON_BUTTON} tool"
								aria-label={t('table.expandAll')}
								use:tooltip={t('table.expandAllTitle')}
								onclick={() => rv.setOpenAll(true)}
							>
								<IconChevronsUpDown aria-hidden="true" />
							</button>
							<button
								class="{ICON_BUTTON} tool"
								aria-label={t('table.collapseAll')}
								use:tooltip={t('table.collapseAllTitle')}
								onclick={() => rv.setOpenAll(false)}
							>
								<IconChevronsDownUp aria-hidden="true" />
							</button>
							{#if treeMeasure}
								<button
									class="{ICON_BUTTON} tool"
									class:on={treemapOn}
									aria-pressed={treemapOn}
									aria-label={t('table.treemap')}
									use:tooltip={t('table.treemapTitle', {
										column: labelOf(treeMeasure)
									})}
									onclick={() => (treemapOn = !treemapOn)}
								>
									<IconLayoutDashboard aria-hidden="true" />
								</button>
							{/if}
						{/if}
					{/if}
					<FilterChips
						filters={filters.shown}
						{labelOf}
						describe={(c, f) => filters.describe(c, f)}
						onopen={openFilterUnder}
						onremove={removeFilter}
					/>
					{@render toolbarNoteText()}
				</div>
			{:else if (hasModes || hostTools) && depth === 0 && !nested}
				<!-- A small table at the top of a document keeps the way to cards and code, and only that. -->
				<div
					class="au-table-toolbar toolbar"
					use:arrowsBetweenButtons
				>
					{#if hostTools}{@render hostTools()}{:else}{@render modes()}{/if}
					{#if oncode && !hostTools}{@render moreButton('code')}{/if}
					{@render toolbarNoteText()}
				</div>
			{/if}
			{@render belowToolbar?.()}

			{#if sel.on}
				<div class="au-selection tool-row">
					<SelectionCount
						selected={sel.rows.length}
						total={navRows.length}
					/>
					{#if sel.columns.size}
						<span class="picked-columns">
							{t('table.columnsPicked', {
								n: fmtCount(pickedColumns.columns.length),
								count: pickedColumns.columns.length
							})}
						</span>
					{/if}
					<!-- Copy as Ctrl+C does; Copy as… for a format of its own. -->
					<button
						class="{ICON_BUTTON} csv"
						disabled={!pickedRows.length}
						use:tooltip={t('table.copyTableTitle')}
						onclick={() => {
							copyFormats(copied(pickedRows), box);
						}}
					>
						<IconCopy aria-hidden="true" />
						<span>{t('table.copy')}</span>
					</button>
					<button
						class="{ICON_BUTTON} csv"
						disabled={!pickedRows.length}
						use:tooltip={t('table.copyAsTitle')}
						onclick={(e) => openCopyAs(e.currentTarget)}
					>
						<span>{t('table.copyAsButton')}</span>
					</button>
					<button
						class="{ICON_BUTTON} csv"
						disabled={!pickedRows.length}
						aria-label={t('table.downloadCsv')}
						use:tooltip={t('table.downloadCsv')}
						onclick={() => downloadCsvFile('table.csv', pickedCsv())}
					>
						<IconDownload aria-hidden="true" />
						<span>{t('table.csv')}</span>
					</button>
					<SelectionActions
						{sel}
						commands={pickedOn(sel.rows)}
					/>
					<span class="keys">
						{t('table.selectionKeys')}
					</span>
				</div>
			{/if}
			<!-- Scrolls both ways so the header and totals can stick: a sticky cell only sticks
			     inside its nearest scrolling box, and horizontal overflow already makes this one.
			     The ring shows while the table in it has the keyboard. -->
			<div
				bind:this={box}
				class="au-table-box scroll-box"
				class:nested
				class:fill
				class:maximized
				style:--below-box={pagerRowHeight
					? `calc(${pagerRowHeight}px + 0.5rem)`
					: undefined}
				bind:clientWidth={boxWidth}
				onscroll={strip.windowed ? windowing.onscroll : undefined}
			>
				<!-- Focusable, so the arrow keys reach its rows: a grid while it has a cursor row
				     (selecting, or focused itself), its rows its children as a grid's must be, and
				     the cursor's row named to a screen reader. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<table
					bind:this={grid}
					class:windowed
					onfocus={(e) => {
						if (e.target === grid) browsing = true;
					}}
					onblur={() => (browsing = false)}
					class="au-table rows-table"
					class:au-fixed={fixedWidths}
					class:au-cards={cm.cards}
					class:au-cards-grid={cardsPerRow > 1}
					class:au-cell-block={!sel.on}
					class:au-picking-cells={sel.dragging}
					style:--cards-per-row={cardsPerRow > 1 ? cardsPerRow : undefined}
					style:min-width={fixedWidths ? `${fixedMinRem}rem` : undefined}
					tabindex={0}
					onkeydown={onBoxKey}
					oncopy={onTableCopy}
					onmousedown={(e) => sel.startDrag(e)}
					onmouseover={(e) => sel.dragOver(e)}
					role={cursorOn ? 'grid' : undefined}
					aria-multiselectable={sel.on || undefined}
					aria-activedescendant={cursorOn && sel.activeRow
						? rowId(sel.activeRow.key)
						: undefined}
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
					<thead class="head">
						<tr bind:this={pins.headRow}>
							<!-- The checkbox column exists only while selecting; the toolbar and the
							     right-click menu turn it on. -->
							{#if sel.on}
								{@const all =
									navRows.length > 0 && sel.rows.length === navRows.length}
								{@const pa = pins.attrs(PIN_SELECT)}
								<th
									class="au-select select-head {pa.class}"
									data-pin-start={cm.pinnedStartCount ? PIN_SELECT : undefined}
									style={pa.style}
								>
									<input
										type="checkbox"
										aria-label={t('table.selectAllItems')}
										checked={all}
										indeterminate={!all && sel.rows.length > 0}
										onchange={() => {
											if (all) sel.selected.clear();
											else sel.selectAll();
										}}
										class="checkbox"
									/>
								</th>
							{/if}
							{#if showIndex}
								{@const pa = pins.attrs(PIN_INDEX)}
								<th
									class="index-head {pa.class}"
									data-pin-start={cm.pinnedStartCount ? PIN_INDEX : undefined}
									style={pa.style}
								>
									#
								</th>
							{/if}
							{#snippet headCell(c: ColumnKey, i: number)}
								{@const pa = pins.attrs(c)}
								<th
									data-key={c}
									data-pin-start={pinSide(c) === 'start' ? c : undefined}
									data-pin-end={pinSide(c) === 'end' ? c : undefined}
									style={pa.style}
									style:min-width={minWidth(c)}
									style:width={widthOf(c)}
									class:au-sized={!!widthOf(c)}
									oncontextmenu={(e) => columnMenu(e, c)}
									class="au-th head-cell {pa.class}"
									class:au-picked-column={sel.columns.has(c)}
									class:au-th-num={cm.numeric[i]}
									dir={cm.numeric[i] ? undefined : 'auto'}
									aria-sort={rv.activeSort?.column === c
										? ARIA_SORT[rv.activeSort.dir]
										: undefined}
								>
									<!-- One row on the heading's baseline; its icons center on the capitals (.line-icon). -->

									<span class="heading">
										{#if sel.on}
											<!-- Picks the column for copying, as a row's checkbox picks the row. -->
											<input
												type="checkbox"
												class="checkbox au-pick-column"
												aria-label={t('table.pickColumn', {
													column: labelOf(c)
												})}
												checked={sel.columns.has(c)}
												onclick={(e) => sel.pickColumn(e, c)}
											/>
										{/if}
										<!-- Required columns no row holds have no cells: the header names them. -->
										{#if cm.missingColumns && c === cm.columns[0]}
											<span
												class="au-invalid au-missing-columns"
												role="img"
												use:tooltip={cm.missingColumns}
												aria-label={cm.missingColumns}
											></span>
										{/if}
										{#if renaming === c && renameEdit(c)}
											<RenameField
												edit={renameEdit(c)!}
												ondone={() => (renaming = undefined)}
											/>
										{:else}
											<button
												class="au-th-sort"
												onkeydown={(e) => {
													if (e.key === 'F2' && renameEdit(c)) renaming = c;
												}}
												onclick={(e) =>
													e.shiftKey ? rv.addSort(c) : toggleSort(c)}
												use:tooltip={[
													cm.columnOptions.get(c)?.description,
													keyTooltip(c, cm.headers[i]),
													derivedNote(c)
												]
													.filter(Boolean)
													.join('\n') || undefined}
											>
												{#if cm.projections.includes(c) || cm.convertedFrom.has(c) || calculated?.includes(c)}
													<!-- Not in the data as such: pulled up from inside a field, calculated, or converted. -->
													{@const Mark =
														cm.convertedFrom.has(c)
														|| calculated?.includes(c)
														|| listProjection(c)
														|| timeProjection(c)
															? IconCalculator
															: IconCornerDownRight}
													<Mark
														class="au-derived derived line-icon"
														aria-label={Mark === IconCalculator
															? t('table.calculated')
															: t('table.fromNestedField')}
													/>
												{/if}
												{@render hiddenText(cm.headers[i])}
												{#if cm.unclear[i]}
													<span
														class="au-unclear-unit"
														role="img"
														use:tooltip={cm.unclear[i]}
														aria-label={cm.unclear[i]}
													>
														<IconCircleQuestionMark
															class="unclear line-icon"
															aria-hidden="true"
														/>
													</span>
												{/if}
												{#if sortPlace(c) >= 0}
													{@const sortAt = sortPlace(c)}
													{@const Arrow =
														rv.sortKeys[sortAt].dir === 'asc'
															? IconChevronUp
															: IconChevronDown}
													<Arrow
														class="sort-arrow line-icon"
														aria-hidden="true"
													/>
													<!-- Sorted by several columns: each one's place in the sort. -->
													{#if rv.sortKeys.length > 1}
														<span
															class="au-sort-place"
															use:tooltip={sortAt > 0
																? t('table.sortsTies')
																: undefined}
														>
															{fmtCount(sortAt + 1)}
														</span>
													{/if}
													{#if rv.mixedMoney(c)}
														<span
															class="au-sorted-by-currency"
															role="img"
															use:tooltip={t('table.sortedByCurrency')}
															aria-label={t('table.sortedByCurrency')}
														>
															<IconTriangleAlert
																class="currency-warning line-icon"
																aria-hidden="true"
															/>
														</span>
													{/if}
												{:else}
													<!-- Unsorted: both arrows, shown while the heading is hovered or focused. -->
													<SpriteIcon
														name="chevrons-up-down"
														class="au-th-sort-icon line-icon"
													/>
												{/if}
											</button>
										{/if}
										<!-- A funnel: faint until the header is hovered, blue while it filters. -->
										<button
											class="au-th-filter"
											class:au-th-filter-on={filters.shown.has(c)}
											use:tooltip={filters.shown.has(c)
												? t('table.filteredBy', {
														filter: filters.describe(c, filters.shown.get(c)!)
													})
												: t('filter.title', { column: cm.headers[i] })}
											aria-label={t('filter.title', {
												column: cm.headers[i]
											})}
											onclick={(e) => openFilterUnder(e, c)}
										>
											<SpriteIcon
												name="funnel"
												class="funnel"
											/>
										</button>
									</span>
									<!-- Amounts in several currencies get no bars: 1,000 CZK and 1,000 USD aren't the same height. -->
									{#if stripsShown && !mixedMoney(c)}
										{@const counted = filters.stripOf(c)}
										{#if counted}
											<ValueStrip
												strip={counted}
												valueText={(v) =>
													isPrimitive(v.sample)
														? cm.formatted(c, v.sample).text
														: v.key}
												edgeText={(n, dates) => stripEdge(c, n, dates)}
												toneOf={(v) => {
													const f = cm.formatted(c, v.sample);
													// A chip with no tone of its own is drawn neutral (Chip.svelte).
													return f.kind === 'chip'
														? (f.tone ?? 'neutral')
														: undefined;
												}}
												onpick={(p) => pickFromStrip(c, p)}
											/>
										{/if}
									{/if}
									<!-- Drag to size the column; a double-click sizes it to its content again. -->
									<span
										class="au-resize"
										class:au-resize-start={pinSide(c) === 'end'}
										class:au-resizing={resizing === c}
										aria-hidden="true"
										use:tooltip={t('table.resizeTitle')}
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
									class="au-gap gap"
									aria-hidden="true"
									style:min-width="{strip.before}px"
								></th>
							{/if}
							{#each strip.shown as c, j (j)}
								{@render headCell(c, strip.start + j)}
							{/each}
							{#if strip.after > 0}
								<th
									class="au-gap gap"
									aria-hidden="true"
									style:min-width="{strip.after}px"
								></th>
							{/if}
							{#each strip.trail as c, j (c)}
								{@render headCell(c, strip.trailStart + j)}
							{/each}
						</tr>
					</thead>
					<!-- The lines move by their toggles and links, whose keys reach it here; picking rows has keys of its own. -->
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
					<tbody
						bind:this={body}
						onkeydown={(e) => {
							if (!sel.on) treeKey(e, e.currentTarget);
						}}
					>
						<!-- Keyed by place on the page, not by row: the next page fills the same rows and cells
						     with its values, which cut the time a page turn takes by about two fifths (2,300 cells)
						     against building every cell again. What a row keeps for itself (opened values, a
						     plugin's view, text shown whole) is made again or reset for each row. An unpaged table's window
						     keys by line instead: scrolling makes only the rows coming into it, and a row it shows
						     stays that row while it scrolls, as a reveal's flash needs. -->
						{#if windowed && win.before}
							{@render spacer(win.before)}
						{/if}
						{#each drawn as line, slot (windowed ? lineKey(line) : slot)}
							{#if line.kind === 'group'}
								{@const subtotals = rv.groupTotals(line)}
								<tr
									class="au-group"
									data-depth={line.depth}
									class:au-differs={line.flagged > 0}
									oncontextmenu={(e) => openGroupMenu(e, line)}
								>
									{#if subtotals}
										{@render groupCells(line, subtotals)}
									{:else}
										<td
											colspan={span}
											class="group-cell"
											style:padding-left="{0.75 + line.depth * 1.25}rem"
										>
											{@render groupToggle(line)}
										</td>
									{/if}
								</tr>
							{:else}
								{@render dataRow(line)}
							{/if}
						{:else}
							<tr>
								<td
									colspan={span}
									class="no-matches"
								>
									{cm.rows.length ? t('table.noMatches') : t('table.noItems')}
									{#if rv.query || filters.shown.size}
										<span class="no-matches-actions">
											{#if rv.query}
												<button
													class="secondary-button"
													onclick={closeSearch}
												>
													{t('table.clearSearchButton')}
												</button>
											{/if}
											{#if filters.shown.size}
												<button
													class="secondary-button"
													onclick={clearFilters}
												>
													{t('table.clearFiltersButton')}
												</button>
											{/if}
										</span>
									{/if}
								</td>
							</tr>
						{/each}
						{#if windowed && win.after}
							{@render spacer(win.after)}
						{/if}
					</tbody>
					{#if rv.totals}
						<TotalsRow
							{strip}
							totals={rv.totals}
							numeric={cm.numeric}
							selecting={sel.on}
							{showIndex}
							{pins}
							{aggLabel}
							oncontextmenu={columnMenu}
						/>
					{/if}
				</table>
			</div>
			{#if printCut}
				<p class="print-cut">
					{t('table.printedColumns', {
						shown: fmtCount(printCut.shown),
						total: fmtCount(printCut.total)
					})}
				</p>
			{/if}

			{#if (pagerBelow && (rv.pageCount > 1 || pagerAlways)) || pickFigures}<div
					class="screen-only pager-row"
					bind:offsetHeight={pagerRowHeight}
				>
					{#if pickFigures}
						<!-- What the picked cells sum up to, as in a spreadsheet's status bar. -->
						<p
							class="pick-figures"
							aria-live="polite"
							use:tooltip={pickFigures.mixed
								? t('table.mixedCurrenciesTotal')
								: undefined}
						>
							{[
								t('table.pickedCells', {
									n: fmtCount(pickFigures.cells),
									count: pickFigures.cells
								}),
								...pickFigures.figures.map((f) =>
									t('table.figure', { figure: f.label, value: f.text })
								)
							].join(' · ')}
						</p>
					{/if}
					{#if pagerBelow && (rv.pageCount > 1 || pagerAlways)}
						{@render pager()}
					{/if}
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

	{#if noteEditing && noteKeyField !== undefined}
		{@const ne = noteEditing}
		{@const keyField = noteKeyField}
		<NoteEditor
			x={ne.x}
			y={ne.y}
			title={ne.title}
			text={(ne.field
				? noteOn(notes, ne.key, ne.field)
				: itemNote(notes, ne.key, keyField)) ?? ''}
			onsave={(text) => {
				userNotes = withNote(notes, ne.key, ne.field, text, keyField);
				noteEditing = undefined;
				refocus();
			}}
			onclose={() => {
				noteEditing = undefined;
				refocus();
			}}
		/>
	{/if}

	{#if settingsPanel}
		<ColumnSettings
			panel={settingsPanel}
			onclose={() => {
				settingsOf = undefined;
				refocus();
			}}
		/>
	{/if}

	{#if filters.popup && filters.choices}
		{@const c = filters.popup.column}
		{@const spread = filters.stripOf(c)}
		<FilterMenu
			x={filters.popup.x}
			y={filters.popup.y}
			label={labelOf(c)}
			kind={filters.choices.kind}
			values={filters.choices.values}
			range={filters.choices.range}
			days={filters.choices.days}
			unique={filters.choices.unique}
			empties={filters.choices.empties}
			format={(v) =>
				isPrimitive(v.sample) ? cm.formatted(c, v.sample).text : v.key}
			bins={spread?.kind === 'bins' && !mixedMoney(c) ? spread : undefined}
			edgeText={(n, dates) => stripEdge(c, n, dates)}
			current={filters.active.get(c)}
			onchange={(f) => {
				filters.set(c, f);
				rv.page = 0;
			}}
			onclose={() => {
				filters.close();
				refocus();
			}}
			{...filterFooter(c)}
			naming={valueNaming(c)}
		/>
	{/if}
</div>

{#snippet groupToggle(line: TreeGroup)}
	{@const open = isOpen(line)}
	<!-- Sticks at its indent, so scrolling sideways keeps the section named. -->
	<button
		class="group-toggle"
		style:left="{0.75 + line.depth * 1.25}rem"
		aria-expanded={open}
		onclick={() => toggleGroup(line)}
	>
		<span class="group-chevron">
			<IconChevronRight
				class="chevron line-icon {open ? 'open' : ''}"
				aria-hidden="true"
			/>
		</span>
		<span
			class="key-path group-label"
			class:flagged={line.flagged}
			use:tooltip={groupNote(line)}
		>
			{line.label.join(' › ')}
		</span>
		<span class="group-size">
			{t(pivot ? 'table.groupKeys' : 'count.items', {
				count: line.size,
				n: fmtCount(line.size)
			})}
		</span>
		{#if line.flagged}
			{@const flagged = { n: fmtCount(line.flagged) }}
			<span class="badge changed group-flagged">
				{pivot === 'missing'
					? t('table.groupMissing', flagged)
					: t('table.groupDiffer', flagged)}
			</span>
		{/if}
	</button>
{/snippet}

<!-- A group line with the table's totals over its own rows: its name in the first column, each
     subtotal under its column, as the footer lays out the totals. -->
{#snippet groupCells(line: TreeGroup, subtotals: (Total | undefined)[])}
	{#if sel.on}<td
			class="group-cell {pins.attrs(PIN_SELECT).class}"
			style={pins.attrs(PIN_SELECT).style}
		></td>{/if}
	{#if showIndex}<td
			class="group-cell {pins.attrs(PIN_INDEX).class}"
			style={pins.attrs(PIN_INDEX).style}
		></td>{/if}
	{#snippet cell(c: ColumnKey, i: number, first: boolean)}
		{#if first}
			<td
				data-key={c}
				class="group-cell group-name"
				class:pinned={!!pinStart(c)}
				style:left={pinStart(c)}
				style:padding-left="{0.75 + line.depth * 1.25}rem"
			>
				{@render groupToggle(line)}
			</td>
		{:else}
			{@const sub = subtotals[i]}
			<td
				data-key={c}
				data-aggregate={sub?.fn}
				class="au-subtotal group-cell group-total"
				class:right={cm.numeric[i]
					|| sub?.fn === 'count'
					|| sub?.fn === 'distinct'}
				class:pinned={!!(pinStart(c) || pinEnd(c))}
				style:left={pinStart(c)}
				style:right={pinEnd(c)}
			>
				{sub?.text ?? ''}
			</td>
		{/if}
	{/snippet}
	{#each strip.lead as c, i (c)}
		{@render cell(c, i, i === 0)}
	{/each}
	{#if strip.before > 0}<td
			class="group-cell"
			aria-hidden="true"
		></td>{/if}
	{#each strip.shown as c, j (j)}
		{@render cell(c, strip.start + j, !strip.lead.length && j === 0)}
	{/each}
	{#if strip.after > 0}<td
			class="group-cell"
			aria-hidden="true"
		></td>{/if}
	{#each strip.trail as c, j (c)}
		{@render cell(c, strip.trailStart + j, false)}
	{/each}
{/snippet}

{#snippet toolbarNoteText()}
	{#if note?.text}<span
			class="toolbar-note"
			{@attach note.shown}
		>
			{note.text}
		</span>{/if}
{/snippet}

{#snippet moreButton(which: 'all' | 'code')}
	<!-- What the toolbar has no room for, a click away: picking items, code, the whole window. -->
	<button
		class="{ICON_BUTTON} tool more"
		class:on={which === 'all' && (sel.on || maximized)}
		aria-haspopup="menu"
		aria-expanded={!!menu?.more}
		aria-label={t('table.more')}
		use:tooltip={t('table.more')}
		onclick={(e) => (menu = { ...below(e.currentTarget), more: which })}
	>
		<IconEllipsis aria-hidden="true" />
	</button>
{/snippet}

{#snippet modes()}
	<!-- Code is in the … menu: the switch keeps to the two ways of showing the table. -->
	<TableModes
		mode={cm.cards ? 'cards' : 'rows'}
		perRow={cardsPerRow}
		withCode={false}
		onmode={setMode}
		onperrow={(n) => (cm.userCardsPerRow = n)}
	/>
{/snippet}

{#snippet rowCheckbox(row: Row)}
	<!-- Picks the row while selecting: in its own cell, or in its card's corner side by side. -->
	<input
		type="checkbox"
		aria-label={t('table.selectItem')}
		tabindex="-1"
		checked={sel.selected.has(row.key)}
		onclick={(e) => sel.clickCheckbox(e, row)}
		class="checkbox"
	/>
{/snippet}

{#snippet spacer(height: number)}
	<!-- The room lines an unpaged table doesn't draw take, so its scrollbar and scrolling stay true. -->
	<tr
		class="au-spacer"
		aria-hidden="true"
	>
		<td
			colspan={span}
			style:height="{height}px"
		></td>
	</tr>
{/snippet}

{#snippet dataRow(line: TreeNode & { kind: 'leaf' })}
	{@const row = line.row}
	{@const detailed = cm.details.filter((c) => !isEmpty(row.cells[c]))}
	<tr
		class="au-row"
		data-depth={line.depth}
		class:au-has-detail={detailed.length > 0}
		class:au-differs={rv.diffs && differs(row)}
		class:au-selected={sel.selected.has(row.key)}
		class:au-active={cursorOn && sel.active === row.key}
		data-row={row.key}
		data-path={pivot || placeOf ? undefined : pathAttr(s, [...path, row.key])}
		id={cursorOn ? rowId(row.key) : undefined}
		aria-selected={sel.on ? sel.selected.has(row.key) : undefined}
		onclickcapture={(e) => runClick(e, commandsOn(row.key), editOn(row.key))}
		onauxclickcapture={(e) => runClick(e, commandsOn(row.key), editOn(row.key))}
		onmousedown={(e) => sel.holdText(e)}
		onclick={(e) => sel.clickRow(e, row)}
		onkeydown={(e) => runKey(e, commandsOn(row.key), editOn(row.key))}
	>
		{#if sel.on}
			<td
				class="au-select select-cell {pins.attrs(PIN_SELECT).class}"
				style={pins.attrs(PIN_SELECT).style}
			>
				{@render rowCheckbox(row)}
			</td>
		{/if}
		{#if showIndex}
			<td
				class="index-cell readout {pins.attrs(PIN_INDEX).class}"
				style={pins.attrs(PIN_INDEX).style}
			>
				{row.key}
			</td>
		{/if}
		<!-- One cell; the loops below render the pinned columns and the window's, without a block
		     per cell to tell a column from a spacer (thousands of them, in nested tables). -->
		{#snippet dataCell(c: ColumnKey, i: number)}
			{@const f = cellFacts(line, c, i)}
			{@const v = f.v}
			{@const shows = f.shows}
			<!-- --value / --t (0 = column min, 1 = max) let custom CSS color-code numbers. -->
			<td
				data-key={c}
				data-path={f.dataPath}
				use:tooltip={[
					c === KEY_COLUMN && row.cells[NOTE_COLUMN] !== undefined
						? String(row.cells[NOTE_COLUMN])
						: undefined,
					f.invalid,
					f.keyMark?.text,
					f.passed,
					f.expected,
					f.note
				]
					.filter(Boolean)
					.join('\n') || undefined}
				class:au-invalid={!!f.invalid}
				class:au-repeated={f.keyMark?.kind === 'repeated'}
				class:au-key-note={f.keyMark?.kind === 'note'}
				oncontextmenu={(e) => columnMenu(e, c, v ?? null, row.cells, row.key)}
				style:--value={f.pos === undefined ? undefined : String(v)}
				style:--t={f.pos === undefined ? undefined : f.pos.toFixed(4)}
				style:--scale-bg={f.scaleBg}
				class:au-scaled={f.scaled}
				style:padding-left={f.treeIndent}
				class:au-diff={f.diff}
				class:au-passed={!!f.passed}
				class:au-expected={!!f.expected}
				style={f.pins.style}
				class="au-td {f.layout} {f.pins.class}"
				class:au-picked-column={sel.columns.has(c)}
				class:au-active-cell={sel.on
					&& sel.active === row.key
					&& sel.activeColumn === c}
				dir={f.layout === 'au-td-num' ? undefined : 'auto'}
				class:au-sized={!!widthOf(c)}
			>
				{#if f.was}
					<!-- What the cell held before, struck through, ahead of what it holds now. -->
					<span
						class="au-was was"
						use:tooltip={t('table.before')}
					>
						{wasText(row, c)}
					</span>
				{/if}
				{#if editing && editing.row === row.key && c === columnKey(editing.edit.column)}
					{@const edit = editing.edit}
					<RenameField
						{edit}
						ondone={() => {
							editing = undefined;
							refocus();
						}}
					/>
				{:else if shows.as === 'treeKey'}
					<!-- The group lines above carry the rest of the path. -->
					<span
						class="key-path"
						use:tooltip={String(row.key)}
					>
						{line.label.length ? line.label.join(' › ') : t('table.rootValue')}
					</span>
				{:else if shows.as === 'missing'}
					<!-- The cell is tinted (td:has(.missing)); the icon says what the tint means. -->
					<span
						class="au-missing missing"
						role="img"
						aria-label={t('table.missingCell')}
						use:tooltip={t('table.missingCellTitle')}
					>
						<IconCircleDashed
							class="line-icon"
							aria-hidden="true"
						/>
					</span>
				{:else if shows.as === 'absent'}
					<!-- The row has no such field: a faint dot, unlike null, [] and {} which it does have. -->
					<span class="absent">·</span>
				{:else if shows.as === 'empty'}
					<EmptyValue list={Array.isArray(v)} />
				{:else if shows.as === 'series'}
					<!-- A series reads as its shape and where it ended; every value on hover. -->
					<Sparkline
						values={shows.values}
						format={(n) => cm.formatted(c, n, row.cells).text}
					/>
				{:else if shows.as === 'ref'}
					{@const open = cellOpen(row, c)}
					<!-- A reference reads as a link to what it names, and opens it in the row below. -->
					<button
						class="au-expand au-ref"
						aria-expanded={open}
						use:tooltip={t(
							open ? 'table.refCloseTitle' : 'table.refOpenTitle',
							{
								ref: refOf(v) ?? (typeof v === 'string' ? v : '')
							}
						)}
						onclick={() => toggle(row, c)}
					>
						<SpriteIcon
							name="chevron-right"
							class="au-expand-chevron line-icon"
						/>
						{shows.ref.name}
					</button>
				{:else if shows.as === 'long'}
					{@const open = cellOpen(row, c)}
					<!-- Too much for a column: a glimpse here, all of it in the row below. -->
					<button
						class="au-expand au-long"
						aria-expanded={open}
						use:tooltip={open ? t('cell.close') : t('cell.openText')}
						onclick={() => toggle(row, c)}
					>
						<SpriteIcon
							name="chevron-right"
							class="au-expand-chevron line-icon"
						/>
						<Primitive
							key={f.key}
							value={v}
							parent={f.parent}
							fieldOptions={f.fieldOptions}
							summary
						/>
					</button>
				{:else if shows.as === 'image'}
					{@const open = cellOpen(row, c)}
					{@const o = v as Record<string, unknown>}
					<!-- An object that wraps an image ({ url, width, height }) shows as the image; the rest
					     opens below. -->
					<span class="au-image-object">
						<Primitive
							key={`${f.key}.${shows.image}`}
							value={o[shows.image]}
							parent={o}
							clamp
						/>
						<button
							class="au-expand"
							aria-expanded={open}
							use:tooltip={open ? t('cell.close') : t('cell.openImageFields')}
							onclick={() => toggle(row, c)}
						>
							<SpriteIcon
								name="chevron-right"
								class="au-expand-chevron line-icon"
							/>
						</button>
					</span>
				{:else if shows.as === 'complex'}
					{@const open = cellOpen(row, c)}
					{@const list = Array.isArray(unwrap(v))}
					{@const summary =
						c === GROUP_ROWS && Array.isArray(v)
							? t('count.items', { count: v.length, n: fmtCount(v.length) })
							: summarize(v, cm.columnOptions.get(c)?.title, s.format.locale)}
					{@const form = list ? undefined : formOf(row, c, summary)}
					<!-- An object reads { its title }, a list [ its count ]: what opens, before it does. -->
					<button
						class="au-expand"
						aria-expanded={open}
						onclick={() => toggle(row, c)}
					>
						<!-- Brackets as a quiet cue (the label carries the meaning): light and tight. -->
						<span class="au-bracket">{list ? '[' : '{'}</span>
						<span>
							{#if isCutShort(v)}<CutMark />{/if}{#if form}<span
									class="au-variant-name variant-name"
								>
									{form} ·
								</span>{/if}{summary}
						</span>
						<span class="au-bracket">{list ? ']' : '}'}</span>
					</button>
				{:else if shows.as === 'list'}
					<!-- A joined list: each item as shown in its field (a date in the reader's format). -->
					<Primitive
						value={shows.list}
						fieldOptions={{ ...f.fieldOptions, format: 'text' }}
						{depth}
						clamp
					/>
				{:else if shows.as === 'primitive'}
					<Primitive
						key={f.key}
						value={v}
						text={f.shown?.text}
						title={f.shown?.title}
						parent={f.parent}
						path={f.path}
						fieldOptions={f.fieldOptions}
						{depth}
						clamp
					/>
				{:else}
					<!-- Made again for each row and column: rows are reused from page to page and cells as
					     the table scrolls sideways, and what a value's view keeps itself belongs to the cell it
					     was made for. -->
					{#key `${row.key}\u0001${c}`}
						<Value
							value={v}
							key={pivot && isComparedColumn(c) ? String(row.key) : c}
							parent={row.cells}
							path={f.path}
							fieldOptions={f.fieldOptions}
							{depth}
						/>
					{/key}
				{/if}
				{#if f.delta}
					{@const d = f.delta}
					<!-- How far a changed number moved: up green, down red. -->
					<span
						class="au-delta delta"
						class:up={d.up}
					>
						{d.text}
					</span>
				{/if}
				{#if c === KEY_COLUMN && compareRules && rv.notCompared(row)}
					<span class="au-not-compared not-compared">
						{t('compare.notCompared')}
					</span>
				{/if}
				{#if f.note}
					<span
						class="au-note-mark note-mark"
						role="img"
						aria-label={t('notes.mark')}
					>
						<IconNote
							class="icon"
							aria-hidden="true"
						/>
					</span>
				{/if}
			</td>
		{/snippet}
		{#each strip.lead as c, i (c)}
			{@render dataCell(c, i)}
		{/each}
		{#if strip.before > 0}
			<td
				class="au-gap gap row-gap"
				aria-hidden="true"
			></td>
		{/if}
		<!-- Keyed by place in the window, as the rows are by place on the page: a step sideways fills the
		     same cells with the columns scrolled into view, about a quarter faster than building them.
		     The heading and group lines' windows are keyed the same way. -->
		{#each strip.shown as c, j (j)}
			{@render dataCell(c, strip.start + j)}
		{/each}
		{#if strip.after > 0}
			<td
				class="au-gap gap row-gap"
				aria-hidden="true"
			></td>
		{/if}
		{#each strip.trail as c, j (c)}
			{@render dataCell(c, strip.trailStart + j)}
		{/each}
	</tr>
	{@const openCol = openColumn(row)}
	<!-- Made again for each row, as its cells' views are: what opens below belongs to its row. -->
	{#key row.key}
		{#if detailed.length}
			<!-- Detail columns in full, across the table; held to the visible width as it scrolls. -->
			<tr
				class="au-detail"
				class:au-selected={cardsPerRow > 1
					&& sel.on
					&& sel.selected.has(row.key)}
				class:au-active={cardsPerRow > 1 && sel.on && sel.active === row.key}
				data-row={row.key}
			>
				<!-- A detail's column menu, as its heading would open it: the detail has no heading. -->
				<td
					colspan={span}
					style:padding-left={rv.treeOn
						? `${0.75 + line.depth * 1.25 + 1.125}rem`
						: undefined}
					oncontextmenu={(e) => {
						// A table inside the detail has opened its own menu.
						if (e.defaultPrevented) return;
						const c = (e.target as Element)
							.closest('.details > [data-key]')
							?.getAttribute('data-key');
						if (c)
							columnMenu(
								e,
								columnKey(c),
								row.cells[c] ?? null,
								row.cells,
								row.key
							);
					}}
				>
					{#if cardsPerRow > 1 && (sel.on || showIndex)}
						<!-- Side by side, a card can't have the row above it: its checkbox and index go in its corner. -->
						<div class="card-corner">
							{#if sel.on}
								{@render rowCheckbox(row)}
							{/if}
							{#if showIndex}<span class="readout">{row.key}</span>{/if}
						</div>
					{/if}
					<div
						class="details"
						style:max-width={boxWidth && !cm.cards
							? `${boxWidth - 24}px`
							: undefined}
					>
						{#each detailed as c (c)}
							<div
								data-key={c}
								class:structured={isStructure(row.cells[c], c)}
							>
								{#if cm.details.length > 1 || cm.cards}
									<span class="detail-label">
										<FieldIcon kind={cm.detailKinds.get(c)} />{cm.headers[
											cm.columns.indexOf(c)
										]}
									</span>
								{/if}
								<span class="detail-value">
									{#if isPrimitive(row.cells[c])}
										<Primitive
											key={primitiveKey(row, c)}
											value={row.cells[c]}
											parent={parentOf(row, c)}
											path={cellPath(row, c)}
											fieldOptions={cm.columnOptions.get(c)}
											open
										/>
									{:else}
										<Value
											value={row.cells[c]}
											key={c}
											parent={row.cells}
											path={cellPath(row, c)}
											fieldOptions={cm.columnOptions.get(c)}
											depth={depth + 1}
										/>
									{/if}
								</span>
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
						class="opened {pins.attrs(PIN_SELECT).class}"
						style={pins.attrs(PIN_SELECT).style}
					></td>
				{/if}
				{#snippet comparedCell(c: ColumnKey)}
					{@const v = row.cells[c]}
					{@const pa = pins.attrs(c)}
					<td
						class="opened compared-cell {pa.class}"
						style={pa.style}
					>
						{#if c !== KEY_COLUMN && unwrap(v) !== v}
							<!-- JSON in a string: a document of its own. -->
							<JsonDocument
								value={unwrap(v)}
								key={String(row.key)}
								path={[...path, row.key, c]}
								fieldOptions={cm.columnOptions.get(c)}
								depth={depth + 1}
							/>
						{:else if c !== KEY_COLUMN && v !== undefined}
							<Value
								value={v}
								key={String(row.key)}
								parent={row.cells}
								path={[...path, row.key, c]}
								fieldOptions={cm.columnOptions.get(c)}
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
						class="au-gap opened gap"
						aria-hidden="true"
					></td>
				{/if}
				{#each strip.shown as c (c)}
					{@render comparedCell(c)}
				{/each}
				{#if strip.after > 0}
					<td
						class="au-gap opened gap"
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
					class="opened open-cell"
				>
					<div
						class="open-body"
						style:width="{boxWidth - 24}px"
					>
						{#if !ref && longText(row.cells[openCol], openCol)}
							<Primitive
								key={primitiveKey(row, openCol)}
								value={row.cells[openCol]}
								parent={parentOf(row, openCol)}
								path={openPath}
								fieldOptions={cm.columnOptions.get(openCol)}
								open
							/>
						{:else if !ref && unwrap(row.cells[openCol]) !== row.cells[openCol]}
							<JsonDocument
								value={unwrap(row.cells[openCol])}
								key={openCol}
								path={openPath}
								fieldOptions={cm.columnOptions.get(openCol)}
								depth={depth + 1}
							/>
						{:else}
							<Value
								value={ref ? ref.value : row.cells[openCol]}
								key={openCol}
								parent={row.cells}
								path={openPath}
								fieldOptions={cm.columnOptions.get(openCol)}
								depth={depth + 1}
							/>
						{/if}
					</div>
				</td>
			</tr>
		{/if}
	{/key}
{/snippet}

<style>
	@layer reset, base, components;
	@layer components {
		.table-block {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 0.5rem;
		}
		.sized-to-table {
			display: flex;
			max-width: 100%;
			flex-direction: column;
			gap: 0.5rem;
			&.full {
				width: 100%;
			}
			&.fit {
				width: fit-content;
			}
			&.roomy {
				min-width: min(100%, 20rem);
			}
		}
		:global(.au-maximized) .sized-to-table.centered {
			margin-inline: auto;
		}
		.toolbar {
			display: flex;
			min-height: 1.75rem;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			contain: inline-size;
			/* On paper its buttons are gone: no height of its own, and the gap below it comes back
			   only with something printed in it (filter chips, the pager). */
			@media print {
				min-height: 0;
				margin-bottom: -0.5rem;
				& > :global(*) {
					margin-bottom: 0.5rem;
				}
			}
		}
		.search {
			max-width: 20rem;
			border-color: var(--color-accent-solid);
		}
		.search-input {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.close-search {
			padding-inline: 0.5rem;
			color: var(--color-muted);
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink-soft);
				}
			}
			& > :global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		.matches {
			flex-shrink: 0;
		}
		.search-rows > :global(svg) {
			color: var(--color-muted);
		}
		.hidden-count {
			margin-left: 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-variant-numeric: tabular-nums;
		}
		.differences,
		.tree-mode {
			flex-shrink: 0;
		}
		.differences[aria-pressed='true'] {
			border-color: var(--color-changed-line);
			background-color: var(--color-changed-soft);
			color: var(--color-changed-ink);
		}
		.keys {
			@media (width < 40rem) {
				display: none;
			}
		}
		.scroll-box {
			width: 100%;
			max-width: 100%;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-lg);
			&:has(> table:focus-visible) {
				box-shadow: 0 0 0 2px
					color-mix(in oklab, var(--color-accent-solid) 50%, transparent);
			}
			/* Each card has its own frame: none around them all. */
			&:has(> .au-cards) {
				border-width: 0;
				border-radius: 0;
			}
		}
		.rows-table {
			width: 100%;
			border-collapse: collapse;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			outline: none;
		}
		.head {
			background-color: var(--color-subtle);
		}
		/* Over the rows' checkboxes: their padding across, the box on the heading's first line. */
		/* Over the rows' checkboxes: their padding across, a heading's down, the box on its line. */
		.select-head {
			width: 0;
			padding: 0.5rem 0.5rem 0.5rem 0.75rem;
			vertical-align: top;
		}
		/*
		 * Every checkbox of the table, the rows', the select-all and the columns': its middle on the
		 * text's capitals (0.5cap above the baseline), as the icons sit. The box is the browser's 13 px;
		 * the text's font sets cap.
		 */
		:is(.select-head, .select-cell) > :global(.checkbox) {
			margin: 0;
			font: inherit;
			vertical-align: calc(0.5cap - 6.5px);
		}
		.index-head {
			vertical-align: top;
			padding: 0.5rem 0.75rem;
			text-align: right;
			font-weight: 500;
			color: var(--color-muted);
		}
		.heading {
			display: inline-flex;
			align-items: baseline;
		}
		.head-cell :global(.derived) {
			color: var(--color-info);
		}
		.head-cell :global(.sort-arrow) {
			color: var(--color-accent);
		}
		/* In the heading's flex line, on the text's baseline by its bottom: down to the capitals' middle. */
		.au-pick-column {
			position: relative;
			top: calc(6.5px - 0.5cap);
			margin-inline-end: 0.375rem;
			font: inherit;
		}
		.au-sort-place {
			margin-inline-start: -0.15em;
			color: var(--color-accent);
			font-size: 0.75em;
			font-variant-numeric: tabular-nums;
		}
		.head-cell :global(.currency-warning) {
			color: var(--color-warn);
		}
		.head-cell :global(.unclear) {
			color: var(--color-faint);
		}
		.head-cell :global(.funnel) {
			width: 0.875em;
			height: 0.875em;
		}
		.gap {
			padding: 0;
		}
		.row-gap {
			border-bottom: 1px solid var(--color-line-faint);
		}

		.group-cell {
			padding-block: 0.125rem;
			padding-right: 0.75rem;
			border-bottom: 1px solid var(--color-line-faint);
			background-color: color-mix(
				in oklab,
				var(--color-subtle) 50%,
				transparent
			);
		}
		/* The name may run past its column into the empty cells beside it. */
		.group-name {
			overflow: visible;
			white-space: nowrap;
		}
		.group-total {
			padding-inline: 0.75rem;
			white-space: nowrap;
			font-variant-numeric: tabular-nums;
			color: var(--color-ink-soft);
			&.right {
				text-align: right;
			}
		}
		.group-toggle {
			position: sticky;
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			/* WCAG 2.5.8's least target, whatever the rows around it. */
			min-height: 1.5rem;
			text-align: left;
		}
		.group-chevron {
			color: var(--color-muted);
			& :global(.chevron) {
				--line-icon-size: 0.875em;
			}
		}
		@media (hover: hover) {
			.group-toggle:hover .group-chevron {
				color: var(--color-ink-soft);
			}
		}
		.key-path {
			font-family: var(--font-mono);
			font-size: 0.92em;
			overflow-wrap: anywhere;
		}
		.group-label {
			color: var(--color-muted);
			&.flagged {
				color: var(--color-ink-soft);
			}
		}
		.group-size,
		.group-flagged {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			white-space: nowrap;
			font-variant-numeric: tabular-nums;
		}
		.group-size {
			color: var(--color-muted);
		}
		/* The browser keeps a row it picked in place as content moves (scroll anchoring); an unpaged table
		   moves its drawn rows as it scrolls, so it would keep scrolling. */
		table.windowed {
			overflow-anchor: none;
		}
		/* Room only: no padding or border of a cell, nothing to hover. */
		.au-spacer td {
			padding: 0;
			border: 0;
		}
		.au-spacer:hover td {
			background: none;
		}
		.no-matches {
			padding: 1.5rem 0.75rem;
			text-align: center;
			color: var(--color-muted);
		}
		.no-matches-actions {
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			gap: 0.5rem;
			margin-top: 0.75rem;
		}
		.print-cut {
			display: none;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			@media print {
				display: block;
			}
		}

		/* The checkbox's cell: a data cell's padding, so picking rows leaves their height as it was;
		   the box on the first line as .select-head's says. */
		.select-cell {
			width: 0;
			padding: 0.1875rem 0.5rem 0.1875rem 0.75rem;
			border-bottom: 1px solid var(--color-line-faint);
			vertical-align: top;
		}
		.index-cell {
			padding: 0.375rem 0.75rem;
			border-bottom: 1px solid var(--color-line-faint);
			text-align: right;
			font-family: var(--font-mono);
		}
		/* What the picked cells sum up to, before the pager in the row under the table; wraps on a phone. */
		.pick-figures {
			margin: 0;
			margin-inline-end: auto;
			padding: 0.375rem 0.25rem;
			font-size: var(--text-xs);
			color: var(--color-muted);
			font-variant-numeric: tabular-nums;
		}
		.was {
			margin-inline-end: 0.375rem;
			color: var(--color-muted);
			text-decoration-line: line-through;
			text-decoration-color: color-mix(
				in oklab,
				var(--color-removed) 70%,
				transparent
			);
		}
		/* A compared value one side lacks: the cell tinted as a change, its icon in the change's ink. */
		td:has(> .missing) {
			background-color: var(--color-changed-soft);
		}
		.missing {
			color: var(--color-changed-ink);
		}
		.absent {
			color: var(--color-faint);
		}
		.variant-name {
			margin-inline-end: 0.25rem;
			color: var(--color-muted);
		}
		.delta,
		.not-compared {
			margin-inline-start: 0.375rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.delta {
			font-variant-numeric: tabular-nums;
			color: var(--color-removed);
			&.up {
				color: var(--color-added);
			}
		}
		.not-compared {
			white-space: nowrap;
			color: var(--color-muted);
		}

		.details {
			position: sticky;
			left: 0.75rem;
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
		}
		.detail-label {
			margin-right: 0.375rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-weight: 500;
			color: var(--color-muted);
		}
		/* A box for the card's grid; on a line it lays out as if it weren't there. */
		.detail-value {
			display: contents;
		}

		/* Cards: no headings, and each row's details as a card of label and value. The row above
		   them keeps only a checkbox or an index, and shows only for those. */
		.au-cards {
			& > thead,
			& > tbody > tr.au-row:not(:has(.select-cell, .index-cell)) {
				display: none;
			}
			& .au-detail > td {
				padding-block: 0.375rem;
				padding-inline: 0;
				border-bottom-color: transparent;
				color: inherit;
			}
			/* Space between cards, not above the first or under the last: the toolbar's gap does that. */
			& > tbody > tr:nth-child(1 of .au-detail) > td {
				padding-top: 0;
			}
			& > tbody > tr:nth-last-child(1 of .au-detail) > td {
				padding-bottom: 0;
			}
			& .details {
				display: grid;
				grid-template-columns: minmax(6rem, max-content) minmax(0, 1fr);
				gap: 0.25rem 1rem;
				padding: 0.625rem 0.875rem;
				border: 1px solid var(--color-line);
				border-radius: var(--radius-md);
				background-color: var(--color-surface);
				& > div {
					display: grid;
					grid-template-columns: subgrid;
					grid-column: 1 / -1;
				}
				/* An object, list or table goes under its label, on a guide line as a nested
				   section does, rather than squeezed into the value column. */
				& > div.structured {
					display: block;
					& > .detail-value {
						margin: 0.25rem 0 0.25rem 0.375rem;
						padding: 0.125rem 0 0.125rem 1rem;
						border-left: 1px solid var(--color-line);
					}
				}
			}
			/* Lined up with the toolbar: cards don't scroll sideways, so nothing to stick to. */
			& .details {
				left: 0;
			}
			& .detail-label {
				margin-right: 0;
				padding-top: 0.125rem;
			}
			/* A card is as narrow as the line of cards makes it: a date, an ID or a number kept
			   on one line in a table's column wraps here rather than running out of the card. */
			& .detail-value {
				display: block;
				min-width: 0;
				overflow-wrap: anywhere;
				& :global(:is(.au-date, .au-plain, .au-aligned)) {
					white-space: normal;
				}
			}
		}
		/* An icon, then its words. */
		.csv > span {
			margin-left: 0.25rem;
		}
		/* Cards side by side: at most --cards-per-row on a line, fewer where each would be
		   narrower than 16rem. The rows above the cards, and their own checkbox cells, don't show:
		   a card carries its checkbox and index in its corner. */
		.au-cards-grid {
			--cards-gap: 0.75rem;
			display: block;
			& > tbody {
				display: grid;
				grid-template-columns: repeat(
					auto-fill,
					minmax(
						max(
							16rem,
							calc(
								(100% - (var(--cards-per-row) - 1) * var(--cards-gap)) /
									var(--cards-per-row)
							)
						),
						1fr
					)
				);
				gap: var(--cards-gap);
				& > tr {
					display: block;
					grid-column: 1 / -1;
				}
				& > tr.au-row {
					display: none;
				}
				& > tr.au-detail {
					position: relative;
					grid-column: auto;
					& > td {
						display: block;
						height: 100%;
						padding: 0;
					}
				}
			}
			/* As tall as the line's tallest card, its fields at the top rather than spread over it. */
			& .details {
				position: static;
				height: 100%;
				align-content: start;
			}
			& .card-corner {
				position: absolute;
				top: 0.5rem;
				right: 0.625rem;
				display: flex;
				align-items: center;
				gap: 0.375rem;
				color: var(--color-faint);
				font-size: var(--text-xs);
			}
			& .au-selected .details {
				border-color: var(--color-accent);
			}
			& .au-active .details {
				outline: 2px solid var(--color-accent);
				outline-offset: -1px;
			}
		}
		/* An opened row's cells, set apart from the rows around them. */
		.opened {
			border-bottom: 1px solid var(--color-line);
			background-color: color-mix(
				in oklab,
				var(--color-subtle) 60%,
				transparent
			);
		}
		.compared-cell {
			padding: 0.75rem;
			vertical-align: top;
		}
		.open-cell {
			padding: 0.75rem;
		}
		.open-body {
			position: sticky;
			left: 0.75rem;
		}
	}
</style>
