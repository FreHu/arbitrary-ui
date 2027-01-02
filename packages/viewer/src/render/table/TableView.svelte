<script
	lang="ts"
	module
>
	// Loads views only some documents need when one first shows (lazy.ts).
	import { lazy } from '../lazy';
	const TableCharts = lazy(() => import('./TableCharts.svelte'));
	const CandleChart = lazy(() => import('../charts/CandleChart.svelte'));
	const TreemapChart = lazy(() => import('../charts/TreemapChart.svelte'));
	const ColumnSummary = lazy(() => import('./ColumnSummary.svelte'));
</script>

<script lang="ts">
	import { sumText } from '../SumText.svelte';
	import { inBackground, startInBackground } from '../in-background';
	import { rowHeadingOf } from '@arbitrary-ui/core/infer/row-heading';
	import { bringIntoView } from '../bring-into-view';
	import { viewLabel } from '../view-label';
	import { tooltip } from '../tooltip.svelte.ts';
	import { changeButton } from '../Changeable.svelte';
	import { CellEditing } from './cell-editing.svelte';
	import { followBoxTop } from './box-top';
	import { oneStopInTree, treeKey } from '../tab-keys';
	import { below } from '../floating';
	import { tick, untrack, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { listPathOf } from '@arbitrary-ui/core/infer/added-columns';

	import {
		isCutShort,
		isPrimitive,
		isComparedColumn,
		joinNotes,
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
	import { refOf } from '@arbitrary-ui/core/infer/schema/refs';
	import { sampleSize } from '@arbitrary-ui/core/infer/sample.svelte';
	import {
		GROUP_COUNT,
		GROUP_ROWS,
		toCsv,
		amountReader,
		readsOver,
		sampleOf,
		type ColumnReads
	} from '@arbitrary-ui/core/infer/table';
	import {
		groupSegments,
		type TreeGroup,
		type TreeNode
	} from '@arbitrary-ui/core/infer/shapes/tree';
	import {
		measureParts,
		type ChartKind,
		type GroupPeriod,
		type FieldOptions,
		type Path
	} from '@arbitrary-ui/core/infer/aui';
	import { formatDerived } from '@arbitrary-ui/core/infer/values';
	import {
		treeCells,
		treeMeasure as measureOf,
		type TreemapNode
	} from '../charts/treemap-cells';
	import type { DistributionPick } from './value-distribution';
	import { pagerPlaces } from './pager-places';
	import { bucketLabel } from '@arbitrary-ui/core/infer/shapes/buckets';
	import {
		edgeDay,
		type DateStep
	} from '@arbitrary-ui/core/infer/value-distribution';
	import { dateFormat } from '@arbitrary-ui/core/i18n/intl';
	import { distributionFilter, weekHourFilter } from './distribution-filter';
	import * as picking from './picked-copy';
	import { TypedNumber } from './typed-number';
	import { cellMenuFromKeys } from './cursor-cell';

	/** Sets how many rows a table needs before its headings show their value distribution: fewer, and you read the rows. */
	const STRIP_MIN_ROWS = 20;

	import EmptyValue from '../EmptyValue.svelte';
	import FieldIcon from '../FieldIcon.svelte';
	import { copyFormats, copyText, fillCopy } from '../clipboard';
	import { canSave, downloadCsvFile } from '../download';
	import FilterChips from './FilterChips.svelte';
	import TablePopups from './TablePopups.svelte';
	import GroupedTable from './GroupedTable.svelte';
	import MaximizeButton from '../MaximizeButton.svelte';
	import Pager from './Pager.svelte';
	import TableToolbar from './TableToolbar.svelte';
	import { toolbarNote } from '../toolbar-note.svelte';
	import '../palette.css';
	import { PinOffsets } from './pins.svelte';
	import { columnStrip, sameStrip } from './column-window';
	import { ColumnWidths } from './column-widths.svelte';
	import { TableCells } from './table-cells.svelte';
	import { PrintedTable, printing } from '../printing.svelte';

	import { RowSelection } from './selection.svelte';
	import SelectionBar from './SelectionBar.svelte';

	import TotalsRow from './TotalsRow.svelte';
	import FormulaRow from './FormulaRow.svelte';

	import { TableMenus } from './table-menus.svelte';
	import OpenedRow from './OpenedRow.svelte';
	import type { MenuItem } from '../menu';
	import { runClick, runKey } from './row-commands';
	import RenameField from './RenameField.svelte';
	import { cutText } from '@arbitrary-ui/core/infer/shorten';
	import HeadCell from './HeadCell.svelte';
	import IconCircleDashed from '~icons/lucide/circle-dashed';
	import IconTriangleAlert from '~icons/lucide/triangle-alert';
	import IconNote from '~icons/lucide/sticky-note';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import SpriteIcon from '../SpriteIcon.svelte';
	import CutMark from '../CutMark.svelte';
	import {
		maximize,
		restoreOnEscape,
		toggleOnShortcut
	} from '../maximize.svelte.ts';
	import {
		countedOf,
		PIN_INDEX,
		PIN_SELECT,
		mixedTitle,
		totalTitle,
		treeIndent,
		type Strip,
		type TableMode,
		type Total
	} from './table-view';
	import {
		countFormatter,
		keyNoteAt,
		inTable,
		markInTable,
		markTableScope,
		notInPlace,
		pathAttr,
		pathStartsWith,
		settings,
		tableScope
	} from '../context';
	import Primitive from '../Primitive.svelte';
	import { candlesOf } from '@arbitrary-ui/core/infer/shapes/candles';
	import { TableChartState, type ChartChoice } from './table-charts.svelte';
	import type { Comparison } from './comparison';
	import { TableState } from './table-state.svelte';
	import { choiceUnless } from '../../document/view-choices.svelte';
	import { PRINTED_LINES, RowWindow } from './row-window.svelte';
	import Sparkline from '../charts/Sparkline.svelte';
	import { placedAt, type Gathered, type PlaceOf } from './cells';
	import type { HiddenBy } from '../find/hidden-matches.svelte';

	import Value from '../Value.svelte';
	import { labelsUnit } from './filters.svelte';

	let {
		columns: columnsProp,
		rows: rowsProp,
		path = [],
		fieldOptions: givenOptions,
		depth = 0,
		labels,
		groupable = true,
		columnOverrides,
		itemReads,
		pivot = false,
		segments,
		comparison,
		comparisonMenu,
		compareItems,
		nested: nestedProp,
		belowToolbar,
		groupCharts,
		calculated,
		cellText,
		figureOf,
		onmatched,
		oncode,
		ontiles,
		startCards,
		onstarted,
		placeOf,
		gathered,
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
		/** Gives what reads the cells of a grouped view's items, for the totals over them. */
		itemReads?: (c: ColumnKey) => ColumnReads;
		/** Rows are key paths and columns e.g. languages: absent cells are "missing", the footer counts coverage. */
		pivot?: PivotKind | false;
		/** Pivot only: holds each row key's path segments, for showing keys as a tree. */
		segments?: Map<string, string[]>;
		/**
		 * Says what a diff or pivot found in these rows (diffComparison, pivotComparison): changed from
		 * what, let pass by a rule, expected, on one side only. Handed whole to the models that mark cells.
		 */
		comparison?: Comparison;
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
		/** Lists a grouped view's charts, which its table's … menu offers with the table's own. */
		groupCharts?: ChartChoice[];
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
		/** Finds the figure that copies take in place of a cell's value (picked-copy.ts). */
		figureOf?: picking.FigureOf;
		/** Reports the rows the search and filters leave, each time they change: for a view that shows them too. */
		onmatched?: (rows: Row[]) => void;
		/** Shows the table as written in the file instead (`view: "code"`); unset, the menu doesn't offer it. */
		oncode?: () => void;
		/** Shows the items as tiles; unset where they hold no picture. */
		ontiles?: () => void;
		/** Opens it as cards (`true`) or rows (`false`), as picked above its code; unset, as it was. */
		startCards?: boolean;
		/** Says startCards was taken: a table made again later opens as the reader left it. */
		onstarted?: () => void;
		/**
		 * Finds where a cell sits in the document, for rows gathered from many places (a table split into
		 * its lists' objects); unset, a cell sits at the table's path, its row, its column.
		 */
		placeOf?: PlaceOf;
		/** Says where the rows its cells hold came from, for a table of rows made from others (a group per row). */
		gathered?: Gathered;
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
	const elsewhere = notInPlace();
	markInTable();
	// A pivot's or a group's options aren't the document's to write, nor those of a table opened in
	// one of its cells: what the reader chooses in it is kept apart, never saved (see ViewChoices).
	const scope = untrack(() => {
		if (pivot) return 'pivot';
		return groupable ? tableScope() : 'grouped';
	});
	if (scope !== undefined) markTableScope(scope);

	const table = new TableState({
		rows: () => inputRows,
		columns: () => baseColumns,
		options: () => givenOptions,
		path: () => path,
		settings: s,
		scope,
		gathered: !!untrack(() => gathered),
		overrides: () => columnOverrides,
		itemReads: () => itemReads,
		pivot: () => pivot,
		labels: () => labels,
		segments: () => segments,
		comparison: () => comparison,
		treeOpen: () => depth === 0 && !nested && !!s.treeOpen
	});
	const cm = table.columns;
	const rv = table.rows;
	$effect(() => () => rv.dispose());
	/** Holds the table's options as shown (TableState.fieldOptions). */
	const fieldOptions = $derived(table.fieldOptions);
	const treeSource = $derived(table.treeSource);
	const fmtCount = countFormatter();
	const { filters, differs, isOpen, toggleGroup, mixedMoney } = rv;
	$effect(() => {
		const matched = rv.filtered;
		if (onmatched) untrack(() => onmatched(matched));
	});
	const { parentOf, isDateColumn, aggLabel, aggregateOf, labelOf, kindOf } = cm;

	/** Holds the grouping and its chart as the options shown say: the reader's picks are choices among them. */
	const groupBy = $derived<ColumnKey | undefined>(fieldOptions?.groupBy);
	const activeGroup = $derived(
		groupBy && cm.available.includes(groupBy) ? groupBy : undefined
	);
	/** Holds the period a date column groups by; unset picks one from the dates' span. */
	const dateBucket = $derived<GroupPeriod | undefined>(fieldOptions?.period);
	const chart = $derived<ChartKind | undefined>(fieldOptions?.chart);
	const split = $derived<ColumnKey | undefined>(fieldOptions?.split);
	const pieMeasure = $derived(fieldOptions?.measure ?? GROUP_COUNT);
	/** Sets what the rows are added up by: the count is no option at all. */
	const setMeasure = (m: string) =>
		cm.setTableOption('measure', m === GROUP_COUNT ? null : columnKey(m));

	/**
	 * The grouped table can't resolve a converted or a computed column's options by path, so hand them over; its
	 * group rows carry per-currency rate fields, so their sources must not be converted again.
	 */
	const groupOverrides = $derived(
		Object.fromEntries([
			...[...cm.convertedFrom.keys(), ...(cm.computed?.types.keys() ?? [])].map(
				(key) => [key, cm.columnOptions.get(columnKey(key)) ?? {}]
			),
			...[...cm.conversions.keys()].map((src) => [src, { convert: undefined }])
		])
	);

	/** Shows the summary of every column in the rows' place (ColumnSummary): the … menu's Summarize columns. */
	let summarizing = $state(false);

	/**
	 * Groups the rows by `column`, or with none ungroups them; a period picked for another column goes,
	 * and the file's comes back with the column the file groups by.
	 */
	function groupOn(column: ColumnKey | undefined) {
		cm.setTableOption('groupBy', column ?? null);
		if (column) {
			cm.setTableOption(
				'period',
				column === cm.fileOption('groupBy') ? undefined : null
			);
			rv.query = '';
		}
	}

	/** Holds the scroll box's inner width, scrollbar excluded: an open detail row fills exactly this. */
	let boxWidth = $state(0);
	/** Holds the height of the page controls under the table, 0 when there are none: the box leaves room for them. */
	let pagerRowHeight = $state(0);
	/** Holds how far down the page the box starts, where that is near its top (followBoxTop). */
	let aboveBox = $state<number>();
	const small = $derived(cm.rows.length <= SMALL_TABLE);
	/** A list of bare values has no field that names its rows, so show the index. */
	const showIndex = $derived(
		cm.columns.length === 1 && cm.columns[0] === VALUE_COLUMN
	);
	/**
	 * Counts the cards side by side at most, as the `cardsPerRow` option says: one unless cards are on.
	 * Undefined with cards on and no number set: as many as the width fits (see fittedCards).
	 */
	const cardsPerRow = $derived(cm.cards ? fieldOptions?.cardsPerRow : 1);
	/** Lays cards out as a grid: several may share a line. */
	const cardGrid = $derived(cm.cards && cardsPerRow !== 1);
	let tableWidth = $state(0);
	/** Counts the cards the grid puts on a line, read from its layout: the box shows it while no number is set. */
	let fittedCards = $state<number>();
	$effect(() => {
		// Read again as the width changes, and as a page holds fewer cards than a line fits.
		if (!cardGrid || !tableWidth || !grid || !drawn.length)
			return (fittedCards = undefined);
		const body = grid.querySelector(':scope > tbody');
		// A line's empty places collapse to 0px (auto-fit): only those a card takes count.
		fittedCards = body
			? getComputedStyle(body)
					.gridTemplateColumns.split(' ')
					.filter((track) => track !== '0px').length
			: undefined;
	});
	// Picked above its code: back in that mode.
	untrack(() => {
		if (startCards === undefined) return;
		if (startCards !== cm.cards) cm.setCards(startCards);
		onstarted?.();
	});
	/** Holds a note the block around offers this table's toolbar (see toolbar-note): a document-level one's only. */
	const note = untrack(() =>
		depth === 0 && !nested ? toolbarNote() : undefined
	);
	/** Holds the host's layout buttons, for the document's top table alone (RenderSettings.tableTools). */
	const hostTools = $derived(depth === 0 && !nested ? s.tableTools : undefined);
	/** Holds the key of the item the host has open beside the table, for the top table alone (RenderSettings.openRow). */
	const openRow = $derived(depth === 0 && !nested ? s.openRow : undefined);
	/** Tells whether rows, cards and code are offered: not for a comparison, nor a list of bare values, nor where the host lays it out. */
	const hasModes = $derived(!pivot && cm.available.length > 1 && !hostTools);

	/**
	 * Finds the column a tree's treemap sizes its rectangles by (treeMeasure). None for a comparison,
	 * nor a table that sums nothing.
	 */
	const treeMeasure = $derived.by(() => {
		if (!rv.tree || pivot) return undefined;
		const measure = fieldOptions?.measure;
		return measureOf(
			cm.columns.filter((c) => cm.aggregateOf(c) === 'sum'),
			measure ? measureParts(measure).column : undefined
		);
	});
	/** Shows the tree as a treemap above the table: from the Chart menu, or opened by `chart: "treemap"`. */
	let treemapOn = $state(untrack(() => fieldOptions?.chart === 'treemap'));
	/** Lists the treemap for the chart picker, where the tree has one to draw. */
	const treeCharts = $derived<ChartChoice[]>(
		treeMeasure
			? [
					{
						kind: 'treemap',
						label: t('common.treemap'),
						shown: treemapOn,
						toggle: () => (treemapOn = !treemapOn)
					}
				]
			: []
	);
	/** Turns the tree into the treemap's cells: a row by its amount, a group by its rows' sum. */
	const treemap = $derived.by((): TreemapNode[] | undefined => {
		const c = treeMeasure;
		if (!treemapOn || !rv.tree || !c) return undefined;
		const own = cm.columnOptions.get(c);
		const sample = sampleOf(cm.rows, c, cm.readsOf(c));
		return treeCells(rv.tree, c, {
			keyColumn: treeSource?.column,
			amountOf: amountReader(readsOver(cm.readsOf(c), cm.rows)),
			text: (n, cells) => formatDerived(c, n, sample, cells, s.format, own).text
		});
	});
	/** Switches between rows, cards, tiles and code, from the toolbar. */
	function setMode(mode: TableMode) {
		if (mode === 'code') oncode?.();
		else if (mode === 'tiles') ontiles?.();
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
	/** Marks the table as shown over the whole window (see maximize.svelte.ts). */
	let maximized = $state(false);
	let block = $state<HTMLElement>();
	const MAXIMIZED_PAGE = 100;
	/**
	 * Fills the window with the table or gives it back. Maximized, a page holds a window's worth of rows
	 * for as long as it lasts (Paged.lasting): no choice of the reader's, unless they pick a size then.
	 */
	function setMaximized(on: boolean) {
		if (on === maximized) return;
		maximized = on;
		rv.lasting =
			on && rv.pageSize < MAXIMIZED_PAGE ? MAXIMIZED_PAGE : undefined;
		rv.page = 0;
	}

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
			|| rv.formulaProblems.length > 0
	);

	// Runs after the DOM update: the rows are on the page. What scripts and profiles wait for (`au:table`).
	$effect(() => {
		void rv.visible;
		performance.mark('au:table', {
			detail: { rows: cm.rows.length, nested }
		});
	});
	const charts = new TableChartState({
		fieldOptions: () => fieldOptions,
		input: () => rowsProp,
		rows: () => cm.rows,
		filtered: () => rv.filtered,
		columns: () => cm.columns,
		kindOf: (c) => kindOf(c),
		offersOf: cm.offersOf,
		labelOf: (c) => labelOf(c),
		optionsForColumn: (c) => cm.columnOptions.get(c),
		format: () => s.format,
		count: fmtCount,
		mixedMoney: (c) => mixedMoney(c),
		setScatter: (sc) => cm.setTableOption('scatter', sc),
		fileScatter: () => cm.fileOption('scatter'),
		setGraph: (ends) => {
			cm.setTableOption('view', ends ? 'graph' : ends);
			cm.setTableOption('from', ends ? ends[0] : ends);
			cm.setTableOption('to', ends ? ends[1] : ends);
		},
		fileGraph: () => ({
			view: cm.fileOption('view'),
			from: cm.fileOption('from'),
			to: cm.fileOption('to')
		}),
		isDateColumn: (c) => cm.isDateColumn(c),
		readsOf: cm.readsOf,
		setWeekHours: (c) => cm.setTableOption('weekHours', c)
	});
	const menus: TableMenus = new TableMenus({
		settings: s,
		columns: cm,
		rows: rv,
		selection: sel,
		charts,
		count: fmtCount,
		path: () => path,
		fieldOptions: () => fieldOptions,
		placeOf: () => placeOf,
		pivot: () => pivot,
		groupable: () => groupable,
		calculated: () => calculated,
		leaving: (of) => leaving(of),
		figureOf: () => figureOf,
		compareItems: () => compareItems,
		code: () => oncode,
		split: () => onsplit,
		box: () => box,
		grid: () => grid,
		toolbar: () => toolbar,
		maximized: () => maximized,
		setMaximized,
		summarizing: () => summarizing,
		toggleSummarizing: () => (summarizing = !summarizing),
		distributions: distributionSwitch,
		groupOn,
		viewCharts: () => groupCharts ?? treeCharts,
		expandAll: (c) => cellModel.expandAll(c),
		downloadCsv: () => downloadCsv(),
		copyAsItems: (all) => copyAsItems(all),
		revealColumn,
		editing: () => editing
	});

	/** OHLC bars get a chart above the table; the latest 2,000 are enough to read and to draw. */
	let candlesClosed = $state(false);
	const candles = $derived(candlesOf(cm.rows.slice(-2000), cm.columns));

	/** Says the window is a phone's: a tree's levels step in less there (`--tree-step`, hooks.css). */
	const phone = new MediaQuery('width < 40rem');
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
			const step = phone.current ? 0.75 : 1.25;
			const walk = (nodes: TreeNode[]) => {
				for (const n of nodes)
					if (n.kind === 'leaf')
						measure(n.label.join(' › ').length, 2.625 + n.depth * step);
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
	/** Holds where the page controls go (pagerPlaces). */
	const pagerAt = $derived(
		pagerPlaces({
			option: fieldOptions?.pager,
			pick: s.paging?.controls,
			unpaged: rv.unpaged,
			toolbar,
			searchOpen,
			pageCount: rv.pageCount
		})
	);
	let searchInput = $state<HTMLInputElement>();
	function closeSearch() {
		rv.query = '';
		searchOpen = false;
		rv.page = 0;
	}

	/** Tells whether the header has its formula row: while it's open on a column the header shows, where the rows are the data's items. */
	const formulaRow = $derived(groupable && menus.formulas.showing);
	/** Measures the names' row, which the formula row sticks under. */
	let namesHeight = $state(0);

	/** Says why a column isn't in the data as such: converted, calculated, or added from inside a field. */
	function derivedNote(c: ColumnKey): string | undefined {
		const formula = cm.isFormula(c) && cm.compute?.[c];
		if (formula) return t('formula.computedHere', { formula });
		if (cm.convertedFrom.has(c))
			return t('table.convertedHere', {
				source: labelOf(cm.convertedFrom.get(c) as ColumnKey)
			});
		if (calculated?.includes(c)) return t('table.calculatedHere');
		if (!cm.addedColumns.includes(c)) return undefined;
		return listPathOf(c) ? t('table.calculatedHere') : t('table.addedHere');
	}

	const layoutWidth = $derived.by(() => {
		// A detail row is laid out at the full width: a table that can open one takes it from
		// the start, so opening doesn't make it jump.
		// Maximized, a table keeps its width (see `centered`): stretched over a wide window, its
		// columns drift apart and a row is hard to follow across.
		if (fill || cellModel.expandable || cellModel.anyOpen || cm.cards)
			return 'full';
		return small ? 'fit' : 'fit roomy';
	});

	/** Gives rows as every copy and download takes them. */
	const leaving = $derived(
		picking.leavingWith(cm.leaving, () => cm.itemColumns, figureOf)
	);
	/** Holds what copies need of the columns. */
	const copiedFrom = $derived({
		columns: cm.columns,
		itemColumns: cm.itemColumns,
		labelOf: cm.labelOf,
		leaving
	});
	/** Lists the columns a copy of whole items takes (picked-copy.ts). */
	const wholeItems = $derived(picking.pickedColumns(new Set(), copiedFrom));
	/** Turns the given rows into CSV; by default every row matching the search, in the current sort. */
	const csvText = (of: Row[] = rv.sorted) =>
		toCsv(wholeItems.columns, wholeItems.headers, leaving(of));

	function downloadCsv(of: Row[] = rv.sorted) {
		downloadCsvFile('table.csv', csvText(of));
	}

	/** Lists the columns copying takes while picking (picked-copy.ts). */
	const pickedColumns = $derived(
		sel.columns.size
			? picking.pickedColumns(sel.columns, copiedFrom)
			: wholeItems
	);
	/** Lists the columns picked cells are in: with items picked alone, every one shown. */
	const cellColumns = $derived(
		sel.columns.size ? pickedColumns.columns : cm.columns
	);
	/** Lists the rows copying takes while picking. */
	const pickedRows = $derived(
		picking.pickedRows(sel.rows, sel.columns.size > 0, rv.sorted)
	);
	const pickedCsv = () =>
		toCsv(pickedColumns.columns, pickedColumns.headers, leaving(pickedRows));

	/** Sums up the picked cells, as a spreadsheet's status bar does; undefined while nothing is picked. */
	const pickFigures = $derived(
		sel.rows.length || sel.columns.size
			? picking.pickFigures(pickedRows, cellColumns, {
					kindOf,
					optionsOf: (c) => cm.columnOptions.get(c),
					readsOf: cm.readsOf,
					label: aggLabel,
					format: s.format,
					figureOf
				})
			: undefined
	);

	/** Lists the rows a copy takes: the picked ones, else the keyboard's row. */
	const copyRows = () => picking.copyRows(pickedRows, sel.activeRow);

	/** Lists the rows' cells in `columns` as they show, for an HTML or Markdown table. */
	const shownCells = (of: Row[], columns: ColumnKey[]) =>
		picking.shownCells(of, columns, {
			numeric: cm.isNumeric,
			formatted: (c, v, cells) => cm.formatted(c, v, cells),
			locale: s.format.locale,
			leaving,
			figureOf
		});
	/** Gives what a plain copy of `of` holds: an HTML table as shown, and TSV. */
	const copied = (of: Row[]) => picking.copied(of, pickedColumns, shownCells);

	/** Copies the picked block (or the keyboard's row) on Ctrl+C; text selected with the mouse copies as usual. */
	function onTableCopy(e: ClipboardEvent) {
		if (getSelection()?.toString()) return;
		const of = copyRows();
		if (of.length) fillCopy(e, copied(of));
	}

	/** Lists the Copy as… menu: the formats to copy the picked block in, or `all` the matching items. */
	const copyAsItems = (all: boolean) =>
		picking.copyAsItems(
			all ? rv.sorted : copyRows(),
			all ? wholeItems : pickedColumns,
			{
				whole: all,
				shown: shownCells,
				copyTable: (c) => {
					copyFormats(c, box);
				},
				copyText: (text) => {
					copyText(text, box);
				}
			}
		);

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
	/** Decides what the data cells show and holds which one of each row is open. */
	const cellModel: TableCells = new TableCells({
		settings: s,
		columns: cm,
		rows: rv,
		pins: () => pins,
		path: () => path,
		pivot: () => pivot,
		placeOf: () => placeOf,
		elsewhere: () =>
			typeof elsewhere === 'object' ? elsewhere.why() : undefined,
		gathered: () => !!gathered,
		comparison: () => cm.comparison,
		cellText: () => cellText,
		noteText: (row, c) => menus.noteText(row, c),
		cutRows: (c) => {
			const cut = new Set(
				[
					...(grid?.querySelectorAll(
						`:scope > tbody > .au-row > .au-td[data-key="${CSS.escape(c)}"] > .au-long[data-cut]`
					) ?? [])
				].map((el) => el.closest<HTMLElement>('.au-row')!.dataset.row)
			);
			return cut.size
				? navRows.map((r) => r.key).filter((k) => cut.has(String(k)))
				: [];
		}
	});
	const { expanded } = cellModel;
	// A wide table renders the pinned columns and those near the view; spacers stand in for the
	// rest, so the scrollbar and the scroll position behave as if every column were there.
	const widths = new ColumnWidths(cm, () => strip.windowed);
	const { windowing } = widths;

	let lastStrip: Strip | undefined;
	/** Fits the table to paper as it prints, cutting the columns that don't fit (`printed.cut`). */
	const printed = new PrintedTable(() => box);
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
		const cut = printing.on && printed.cut ? printed.cut.shown : cells.length;
		const next = columnStrip(
			cells.slice(0, cut),
			Math.min(cm.pinnedStartCount, cut),
			cut < cells.length ? 0 : cm.pinnedEndCount,
			(i) => widths.columnWidth(i),
			() => ({ scrollLeft: windowing.scrollLeft, width: boxWidth || 1600 }),
			printing.on ? Infinity : undefined
		);
		return (lastStrip = sameStrip(lastStrip, next) ? lastStrip : next);
	});
	$effect(() => {
		if (!strip.windowed) return;
		void boxWidth;
		untrack(() => windowing.measure(pins.headRow));
	});
	/** A wide table keeps its measured widths: columns out of view render as spacers. */
	const fixedWidths = $derived(keyColumnRem !== undefined && !strip.windowed);
	/** Says two sides are compared key by key: two objects, such as two files of settings or two tokens. */
	const twoSides = $derived(
		keyColumnRem !== undefined
			&& cm.columns.filter(isComparedColumn).length === 2
	);
	/**
	 * Keeps a comparison no narrower than 10rem per column compared: on a phone the table scrolls
	 * sideways, rows and all, rather than squeezing each language to a word. Two sides share what the
	 * box has instead, down to 7rem each, their values wrapping: both are then seen whole.
	 */
	const fixedMinRem = $derived.by(() => {
		const columns = [...strip.lead, ...strip.shown, ...strip.trail];
		const keyRem = Math.min(keyColumnRem ?? 0, ((boxWidth || 1600) * 0.4) / 16);
		const others = columns.filter((c) => !isComparedColumn(c));
		const fixed =
			(sel.on ? 2.25 : 0)
			+ (showIndex ? 4 : 0)
			+ others.reduce((sum, c) => sum + (c === KEY_COLUMN ? keyRem : 10), 0);
		const compared = columns.length - others.length;
		const side =
			twoSides && boxWidth
				? Math.max(7, Math.min(10, (boxWidth / 16 - fixed) / 2))
				: 10;
		return fixed + compared * side;
	});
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

	/** Holds the table's body: an unpaged table's window measures where it sits. */
	let body = $state<HTMLTableSectionElement>();
	/** Holds which lines an unpaged table draws: those on screen (`pager: none`). */
	const win = new RowWindow(() => rv.visible.length);
	/** Says the table draws only the lines on screen: unpaged, and not printing, which needs them all. */
	const windowed = $derived(rv.unpaged && !printing.on);
	/** Lists the lines drawn: a page, or an unpaged table's window; on paper, its first PRINTED_LINES. */
	const drawn = $derived.by(() => {
		if (windowed) return win.slice(rv.visible);
		return rv.unpaged ? rv.visible.slice(0, PRINTED_LINES) : rv.visible;
	});
	$effect(() => {
		const rows = windowed && body;
		// Untracked: rows of uneven height would change what it reads with every draw, without end.
		return rows ? untrack(() => win.attach(rows)) : undefined;
	});
	// Lines opened, closed, filtered or sorted: the window works out again what is on screen.
	$effect(() => {
		void rv.visible;
		if (windowed) untrack(() => win.update());
	});
	/** Says the page or the window draws only some of the lines, so a screen reader is told how many there are. */
	const drawnInPart = $derived(windowed || rv.pageCount > 1);
	/** Gives the place among all rows, the heading the first, of the line drawn at `slot`. */
	const rowIndex = (slot: number) =>
		drawnInPart
			? (windowed ? win.start : rv.current * rv.pageSize) + slot + 2
			: undefined;
	/** Counts the columns before the data's: the checkboxes and the numbers. */
	const besideColumns = $derived((sel.on ? 1 : 0) + (showIndex ? 1 : 0));
	/** Gives each column's place among all, where only those near the view are drawn. */
	const colIndexes = $derived(
		strip.windowed
			? new Map(cm.columns.map((c, i) => [c, i + 1 + besideColumns]))
			: undefined
	);

	/**
	 * Holds what a screen reader is told once a filter or another page changed which items show. Not for a search,
	 * which says its own count, nor while the arrows move the cursor, which names the row it reached.
	 */
	let said = $state('');
	let saidOf: { filters: unknown; query: string; page: number } | undefined;
	$effect(() => {
		const now = { filters: filters.shown, query: rv.query, page: rv.current };
		const was = saidOf;
		saidOf = now;
		if (!was || was.query !== now.query) return;
		if (was.filters === now.filters && (was.page === now.page || cursorOn))
			return;
		said = untrack(() =>
			rv.lines.length ? rv.rangeText : t('find.noMatches')
		);
	});

	/**
	 * Names the column whose cells head their rows: a pivot's keys, a grouped table's groups, else the one that names
	 * the items (rowHeadingOf).
	 */
	const rowHeading = $derived.by(() => {
		if (pivot) return KEY_COLUMN;
		if (gathered) return cm.columns[0];
		return rowHeadingOf(
			cm.rows.map((r) => r.cells),
			cm.columns,
			fieldOptions?.title
		);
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

	/**
	 * Finds the row and column a path to reveal goes through, and whether it goes deeper than the cell.
	 * Rows gathered from many places (a pivot's sides, a split, a group's items) are found by where
	 * their cells sit; a grouped table's rows by the items they hold; else by the path's next key.
	 */
	function revealedCell(
		at: Path
	): { row: Row; column?: ColumnKey; deeper: boolean } | undefined {
		const rowOf = (key: RowKey) => rowByKey.get(String(key));
		if (placeOf) {
			const hit = placedAt(cm.rows, cm.columns, placeOf, at);
			const row = hit && rowOf(hit.row);
			return (
				row && {
					row,
					column: hit.column,
					deeper: at.length > hit.place.length
				}
			);
		}
		if (gathered) {
			const hit = gathered.holderOf(at);
			const row = hit && rowOf(hit.row);
			return row && { row, column: hit.column, deeper: true };
		}
		if (at.length <= path.length || !pathStartsWith(at, path)) return undefined;
		const rest = at.slice(path.length);
		const row = rowOf(rest[0]);
		return (
			row && {
				row,
				column: cm.columns.find((c) => String(c) === String(rest[1])),
				deeper: rest.length > 2
			}
		);
	}
	/** Finds each of the table's rows by its key, as text: a path's segment may be either. */
	const rowByKey = $derived(new Map(cm.rows.map((r) => [String(r.key), r])));

	/** Holds the keys of the rows the search and the filters leave, as text, to tell what they hide. */
	const searchedKeys = $derived(
		new Set(rv.searched.rows.map((r) => String(r.key)))
	);
	const shownKeys = $derived(new Set(rv.filtered.map((r) => String(r.key))));
	/** Lists the filters that leave `row` out. */
	const filtersHiding = (row: Row) =>
		[...filters.active].filter(
			([c, f]) => !filters.keep([row], new Map([[c, f]])).length
		);
	/** Says what hides the value at `at`, where it is in one of this table's rows the reader left out. */
	function hiddenBy(at: Path): HiddenBy | undefined {
		const row = revealedCell(at)?.row;
		const k = row && String(row.key);
		if (!row || shownKeys.has(k!)) return undefined;
		if (!searchedKeys.has(k!)) return 'search';
		// Left out by Differences only, which the find doesn't offer to turn off.
		return filtersHiding(row).length ? 'filter' : undefined;
	}
	// While the search or the filters leave rows out, a find asks which of its matches they hide.
	$effect(() => {
		const hiding = s.hiding;
		if (!hiding || rv.filtered.length === cm.rows.length) return;
		return untrack(() =>
			hiding.add({
				hiddenBy,
				show(at, by) {
					const row = revealedCell(at)?.row;
					if (!row) return;
					if (by === 'search') closeSearch();
					else for (const [c] of filtersHiding(row)) filters.set(c, undefined);
				}
			})
		);
	});

	// A path to reveal through one of these rows: open the tree's groups above it, page to it, scroll to its column
	// where that isn't rendered, and open the cell it goes into.
	$effect(() => {
		const reveal = s.reveal;
		if (!reveal) return;
		untrack(() => {
			const hit = revealedCell(reveal.path);
			if (!hit) return;
			const { row, column: c } = hit;
			if (!lineIndex.has(row.key)) rv.openTo(row.key);
			const line = lineIndex.get(row.key);
			if (line === undefined) return;
			showLine(line);
			if (c !== undefined) inBackground(renderColumn(c));
			if (pivot) return;
			// A match in a line that starts closed opens it: never counted and left out of sight.
			if (c !== undefined && cm.isClosedDetail(c))
				cellModel.openDetail(row.key, c, true);
			else if (
				c !== undefined
				&& hit.deeper
				&& cellModel.isComplex(row.cells[c], c)
			)
				expanded.set(row.key, c);
		});
	});

	/** Marks that the table itself has focus, not picking: its arrows move a cursor cell (moveKey). */
	let browsing = $state(false);
	/** Takes a number typed over the cells, which would open menus and choose from them. */
	const numberKeys = new TypedNumber({
		shown: () => !!menus.menu?.digit,
		close: () => {
			menus.dropDigitMenu();
			sel.focus();
		}
	});
	/** Hands a number's keys to numberKeys, on the table or in the menu a digit of it opened. */
	function onNumberKey(e: KeyboardEvent) {
		const onTable = e.target === grid;
		if (!onTable && !menus.menu?.digit) return;
		if (!numberKeys.key(e, onTable)) return;
		e.preventDefault();
		e.stopPropagation();
	}

	const editing: CellEditing = new CellEditing({
		settings: s,
		columns: cm,
		cells: cellModel,
		selection: sel,
		path: () => path,
		navRows: () => navRows,
		grid: () => grid,
		reveal: revealColumn,
		ownRows: () => !pivot && !placeOf,
		ownCells: () => !pivot,
		keepShown: (row) => rv.keepShown(row),
		elsewhere,
		gathered: () => !!gathered
	});

	/** Tells whether a row is the cursor's: while picking rows, or while the table has focus. */
	const cursorOn = $derived(sel.on || browsing);

	/**
	 * Reads selection keys first (see RowSelection.handleKey), or, not picking, the cursor's keys on the
	 * table itself (RowSelection.moveKey: Shift picks a block, as a drag does); then the table's own.
	 */
	function onBoxKey(e: KeyboardEvent) {
		if ((e.target as Element).closest('input, select, textarea')) return;
		// F2 on a card's value changes that one, as Enter does.
		const own = (e.target as Element).closest<HTMLElement>('.au-change');
		if (own && e.key === 'F2') {
			e.preventDefault();
			own.click();
			return;
		}
		// F2 or Enter edits the cursor's cell, as in a spreadsheet. Enter on a cell that can't be
		// changed does what it does outside editing.
		const opens =
			e.key === 'F2'
			|| (e.key === 'Enter'
				&& e.target === grid
				&& !(e.shiftKey || e.ctrlKey || e.altKey || e.metaKey));
		if (opens && s.edit && sel.activeColumn !== undefined) {
			const row = sel.activeRow;
			if (row && editing.change(row, sel.activeColumn)) {
				e.preventDefault();
				return;
			}
			if (e.key === 'F2') return;
		}
		// F2 can only mean a change: said where that is, each time.
		if (
			e.key === 'F2'
			&& sel.activeRow
			&& sel.activeColumn !== undefined
			&& editing.sayOff(sel.activeRow, sel.activeColumn)
		) {
			e.preventDefault();
			return;
		}
		if (!sel.on) {
			// A key on a link or button in a row is that line's (treeKey).
			if (e.target !== grid) return;
			if (sel.moveKey(e)) {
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
				? runKey(e, menus.pickedOn(sel.rows))
				: sel.activeRow
					&& runKey(
						e,
						menus.commandsOn(sel.activeRow.key),
						editing.editOn(sel.activeRow.key)
					)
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
				// The cursor's cell where it opens, else the first in the row that does.
				const at = sel.activeColumn;
				const c =
					at !== undefined && editing.opensAt(row, at)
						? at
						: cm.columns.find((c) => editing.opensAt(row, c));
				if (c) editing.toggle(row, c);
				break;
			}
			case 'c':
			case 'C':
				// Ctrl+C itself copies through the copy event (onTableCopy); with Shift, it asks how.
				if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || !copyRows().length)
					return;
				menus.openCopyAs();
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
					inBackground(menus.headerMenu(c));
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
	 * Shows the value distribution under the headings where there are rows enough for a shape to tell anything. A
	 * pivot has none: its rows are fields and its columns sides of a comparison, so a column holds
	 * values of unrelated fields that no share or spread compares. Past the rows a guess reads
	 * (sampleSize, a display setting), a table shows none unless its options ask for them: each
	 * value distribution counts every row, and on a million rows they took 1.4 s of the open.
	 */
	const distributionsShown = $derived(
		!pivot
			&& cm.rows.length >= STRIP_MIN_ROWS
			&& (fieldOptions?.valueDistribution ?? cm.rows.length <= sampleSize())
	);
	/**
	 * Gives the … menu's switch of those charts: only on the data's own items under headings, enough of
	 * them, with a column that has something to draw. Past the rows a guess reads, no column is
	 * tried first: that takes long, which is why the charts are off there.
	 */
	function distributionSwitch() {
		const byDefault = cm.rows.length <= sampleSize();
		if (
			!groupable
			|| pivot
			|| cm.cards
			|| summarizing
			|| cm.rows.length < STRIP_MIN_ROWS
			|| (byDefault
				&& !cm.columns.some((c) => !rv.mixes(c) && filters.distributionOf(c)))
		)
			return undefined;
		const on = distributionsShown;
		return {
			on,
			toggle: () =>
				cm.setTableOption(
					'valueDistribution',
					choiceUnless(
						!on === byDefault,
						!on,
						cm.fileOption('valueDistribution')
					)
				)
		};
	}

	/**
	 * Writes a value distribution bar's edge or figure (EdgeText): an amount as shown in its column, a
	 * time to the bars' step, its day alone for bars of days. Edges are times on the reader's clock,
	 * read in UTC; a span is written once, what both ends share not repeated.
	 */
	function distributionEdge(
		c: ColumnKey,
		n: number,
		dates: boolean,
		step: DateStep = 'day',
		to?: number
	): string {
		const { amounts, units } = cm.readsOf(c);
		const own = cm.columnOptions.get(c);
		if (!dates)
			return formatDerived(
				c,
				n,
				// It holds the plain numbers beside another kind too, as the range filter does.
				amounts && !labelsUnit(amounts)
					? undefined
					: sampleOf(cm.rows, c, cm.readsOf(c)),
				undefined,
				s.format,
				units?.all ? units.all.options(own) : own
			).text;
		if (step === 'day' && to === undefined)
			return bucketLabel(edgeDay(n), 'day', s.format.locale);
		const format = dateFormat(s.format.locale, {
			dateStyle: 'medium',
			...(step !== 'day' && {
				timeStyle: step === 'second' ? 'medium' : 'short'
			}),
			timeZone: 'UTC'
		});
		return to === undefined ? format.format(n) : format.formatRange(n, to);
	}

	/**
	 * Filters to what was clicked in a heading's value distribution: a value, or a bar's span. Clicking what the
	 * column is already filtered to undoes it; the folded rest opens the filter menu.
	 */
	function pickFromDistribution(c: ColumnKey, p: DistributionPick) {
		if (p.kind === 'rest') {
			const th = box?.querySelector(`thead th[data-key="${CSS.escape(c)}"]`);
			if (!th) return;
			const { x, y } = below(th);
			filters.open(c, x, y);
			return;
		}
		filters.toggle(c, distributionFilter(filters.active.get(c), p));
	}

	function removeFilter(column: ColumnKey) {
		filters.set(column, undefined);
	}

	/** Gives the table the focus of a button that goes with its own press, from the keyboard. */
	const keepFocus = (e: MouseEvent) => {
		if (!e.detail) sel.focus();
	};

	/** Removes every filter that narrows the rows: the empty table's Clear filters. */
	function clearFilters() {
		for (const c of [...filters.shown.keys()]) filters.set(c, undefined);
	}

	/**
	 * Returns the column's heading. A wide table renders a window of its columns: one outside it is scrolled to
	 * first, then found once it renders.
	 */
	async function renderColumn(column: ColumnKey) {
		const find = () =>
			box?.querySelector(`thead th[data-key="${CSS.escape(column)}"]`);
		let th = find();
		const i = cm.columns.indexOf(column);
		if (!th && strip.windowed && box && i >= 0) {
			let x = 0;
			for (let j = cm.pinnedStartCount; j < i; j++) x += widths.columnWidth(j);
			box.scrollLeft = x;
			windowing.scrollLeft = box.scrollLeft;
			await tick();
			th = find();
		}
		return th ?? undefined;
	}

	/** Scrolls the column's heading into view and returns it. */
	async function revealColumn(column: ColumnKey) {
		const th = await renderColumn(column);
		if (th) bringIntoView(th, 'nearest');
		return th;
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
		if (maximized && !menus.menu && !filters.popup) restoreOnEscape(e, block);
		toggleOnShortcut(e, block, () => setMaximized(!maximized));
	}}
/>

<!-- Listens for keys pressed in the table inside. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={block}
	class="au-table-block table-block"
	onkeydowncapture={onNumberKey}
	{@attach maximize(
		() => maximized,
		() => setMaximized(false)
	)}
>
	{#if activeGroup}
		<GroupedTable
			group={activeGroup}
			rows={cm.rows}
			filtered={rv.filtered}
			columns={cm.columns}
			hasColumn={(c) => cm.allColumns.includes(columnKey(c))}
			{aggregateOf}
			{aggLabel}
			{labelOf}
			{isDateColumn}
			optionsOf={(c) => cm.columnOptions.get(c)}
			readsOf={cm.readsOf}
			{mixedMoney}
			overrides={groupOverrides}
			pageSize={fieldOptions?.pageSize}
			{path}
			{placeOf}
			{depth}
			{nested}
			bind:dateBucket={
				() => dateBucket, (p) => cm.setTableOption('period', p ?? null)
			}
			bind:chart={() => chart, (c) => cm.setTableOption('chart', c ?? null)}
			bind:split={() => split, (c) => cm.setTableOption('split', c ?? null)}
			bind:measure={() => pieMeasure, setMeasure}
			onungroup={() => groupOn(undefined)}
			ongroup={groupOn}
			onfiltergroup={(picked) => {
				for (const [c, f] of picked) filters.set(c, f);
				groupOn(undefined);
			}}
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
				onemptied={() => sel.focus()}
				problems={menus.formulaProblems()}
			/>
		</GroupedTable>
	{:else if summarizing}
		<ColumnSummary
			rows={rv.filtered}
			columns={cm.columns}
			{labelOf}
			{kindOf}
			readsOf={cm.readsOf}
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
			onpickhist={(c, bin) => {
				filters.toggle(
					c,
					distributionFilter(filters.active.get(c), { kind: 'bin', ...bin })
				);
			}}
			filterOf={(c) => filters.active.get(c)}
			onpickweek={(c, weekday, hour) => {
				filters.toggle(c, weekHourFilter(filters.active.get(c), weekday, hour));
			}}
		/>
		{#if treemap && treeMeasure}
			<TreemapChart
				cells={treemap}
				title={t('table.sumOf', { column: labelOf(treeMeasure) })}
				onclose={() => (treemapOn = false)}
			/>
		{/if}
		<!-- Sized to content up to the pane width: a full-width table strands narrow columns at the far
		     edge. Tiny tables stretch to the block's minimum so the toolbar lines up with them. -->
		<!-- centered: in the middle of the window when over it, this table maximized or the document
		     it is the whole of; a table further down a maximized document stays with its section. -->
		<div
			class={[
				`sized-to-table ${layoutWidth}`,
				{ centered: maximized || depth === 0 }
			]}
		>
			<!-- Every row of a small table is visible, so search and paging would be noise.
			     CSV export lives in the right-click menu for all tables. -->
			{#if toolbar || ((hasModes || hostTools) && depth === 0 && !nested)}
				<TableToolbar
					full={toolbar}
					{rv}
					{cm}
					{menus}
					{hostTools}
					{searchOpen}
					bind:searchInput
					onopensearch={() => (searchOpen = true)}
					onclosesearch={closeSearch}
					onleave={refocus}
					{hasModes}
					{cardsPerRow}
					{fittedCards}
					onmode={setMode}
					withTiles={!!ontiles}
					moreOn={sel.on || maximized}
					code={!!oncode}
					pager={pagerAt.above ? pager : undefined}
					pivot={!!pivot}
					{comparisonMenu}
					treeToggle={!!treeSource && cm.columns.includes(treeSource.column)}
					onfilteropen={openFilterUnder}
					onfilterremove={removeFilter}
					onfiltersgone={() => sel.focus()}
					{note}
				/>
			{/if}
			{@render belowToolbar?.()}

			{#if sel.on}
				<SelectionBar
					{sel}
					total={navRows.length}
					pickedColumns={pickedColumns.columns.length}
					canCopy={pickedRows.length > 0}
					oncopy={() => {
						copyFormats(copied(pickedRows), box);
					}}
					oncopyas={(at) => menus.openCopyAs(at)}
					ondownload={canSave()
						? () => downloadCsvFile('table.csv', pickedCsv())
						: undefined}
					commands={menus.pickedOn(sel.rows)}
				/>
			{/if}
			<!-- Scrolls both ways so the header and totals can stick: a sticky cell only sticks
			     inside its nearest scrolling box, and horizontal overflow already makes this one.
			     The ring shows while the table in it has the keyboard. -->
			<div
				bind:this={box}
				{@attach (el) => followBoxTop(el, (px) => (aboveBox = px))}
				class={['au-table-box scroll-box', { nested, fill, maximized }]}
				style:--above-box={aboveBox === undefined
					? undefined
					: `max(2.75rem, ${aboveBox}px)`}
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
					class={[
						'au-table rows-table',
						{
							windowed,
							'au-editing': s.edit && !pivot,
							'au-fixed': fixedWidths,
							'two-sides': twoSides,
							'au-cards': cm.cards,
							'au-cards-grid': cardGrid,
							'au-cards-fit': cardGrid && cardsPerRow === undefined,
							'au-cell-block': !sel.on,
							'au-picking-cells': sel.dragging
						}
					]}
					onfocus={(e) => {
						if (e.target === grid) browsing = true;
					}}
					onblur={() => (browsing = false)}
					bind:clientWidth={tableWidth}
					style:--cards-per-row={cardGrid ? cardsPerRow : undefined}
					style:min-width={fixedWidths ? `${fixedMinRem}rem` : undefined}
					style:--au-formula-row-top={formulaRow
						? `${namesHeight}px`
						: undefined}
					tabindex={0}
					onkeydown={onBoxKey}
					oncopy={onTableCopy}
					oncontextmenu={(e) => cellMenuFromKeys(e, e.currentTarget)}
					onpointerdown={editing.clicks.pointerdown}
					onmousedown={(e) => {
						editing.clicks.mousedown(e);
						sel.startDrag(e);
					}}
					onmouseup={editing.clicks.mouseup}
					onmouseover={(e) => sel.dragOver(e)}
					role={cursorOn ? 'grid' : undefined}
					aria-label={viewLabel(s, path)}
					aria-rowcount={drawnInPart ? rv.lines.length + 1 : undefined}
					aria-colcount={colIndexes
						? cm.columns.length + besideColumns
						: undefined}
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
						<tr
							aria-rowindex={drawnInPart ? 1 : undefined}
							bind:this={pins.headRow}
							bind:offsetHeight={namesHeight}
						>
							<!-- The checkbox column exists only while selecting; the toolbar and the
							     right-click menu turn it on. -->
							{#if sel.on}
								{const all = $derived(
									navRows.length > 0 && sel.rows.length === navRows.length
								)}
								{const pa = $derived(pins.attrs(PIN_SELECT))}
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
								{const pa = $derived(pins.attrs(PIN_INDEX))}
								<th
									class="index-head {pa.class}"
									data-pin-start={cm.pinnedStartCount ? PIN_INDEX : undefined}
									style={pa.style}
								>
									#
								</th>
							{/if}
							{#snippet headCell(c: ColumnKey, i: number)}
								<HeadCell
									{c}
									{i}
									colIndex={colIndexes?.get(c)}
									{cm}
									{rv}
									{sel}
									{menus}
									{widths}
									{pins}
									{calculated}
									{derivedNote}
									distributions={distributionsShown}
									count={fmtCount}
									edgeText={distributionEdge}
									onpick={pickFromDistribution}
									onfilter={openFilterUnder}
								/>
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
						{#if formulaRow}
							<FormulaRow
								{cm}
								formulas={menus.formulas}
								{span}
								width={boxWidth}
								locale={s.format.locale}
							/>
						{/if}
					</thead>
					<!-- The lines move by their toggles and links, whose keys reach it here; picking rows has keys of its own. -->
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
					<tbody
						bind:this={body}
						{@attach oneStopInTree}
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
								{const subtotals = $derived(rv.groupTotals(line))}
								<tr
									aria-rowindex={rowIndex(slot)}
									class={[
										'au-group',
										{ 'au-differs': line.flagged + line.wrong > 0 }
									]}
									data-depth={line.depth}
									oncontextmenu={(e) => menus.openGroupMenu(e, line)}
								>
									{#if subtotals}
										{@render groupCells(line, subtotals)}
									{:else}
										<td
											colspan={span}
											class="group-cell"
											style:padding-left={treeIndent(line.depth)}
										>
											{@render groupToggle(line)}
										</td>
									{/if}
								</tr>
							{:else}
								{@render dataRow(line, slot)}
							{/if}
						{:else}
							<tr>
								<td
									colspan={span}
									class="no-matches"
								>
									{cm.rows.length ? t('find.noMatches') : t('table.noItems')}
									{#if rv.query || filters.shown.size}
										<span class="no-matches-actions">
											{#if rv.query}
												<button
													class="secondary-button"
													onclick={(e) => {
														closeSearch();
														keepFocus(e);
													}}
												>
													{t('common.clearSearch')}
												</button>
											{/if}
											{#if filters.shown.size}
												<button
													class="secondary-button"
													onclick={(e) => {
														clearFilters();
														keepFocus(e);
													}}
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
					{#if rv.totals || rv.stated}
						<TotalsRow
							{strip}
							totals={rv.totals}
							stated={rv.stated}
							numeric={cm.numeric}
							selecting={sel.on}
							{showIndex}
							{pins}
							{aggLabel}
							oncontextmenu={menus.columnMenu}
						/>
					{/if}
				</table>
			</div>
			{#if printing.on && drawn.length < rv.visible.length}
				<p class="print-cut">
					{t('table.printedItems', {
						shown: fmtCount(drawn.length),
						total: fmtCount(rv.visible.length)
					})}
				</p>
			{/if}
			{#if printed.cut}
				<p class="print-cut">
					{t('table.printedColumns', {
						shown: fmtCount(printed.cut.shown),
						total: fmtCount(printed.cut.total)
					})}
				</p>
			{/if}

			{#if pagerAt.below || pickFigures || editing.newItemIn !== undefined || editing.asking || editing.problem}<div
					class="screen-only pager-row"
					bind:offsetHeight={pagerRowHeight}
				>
					{#if editing.newItemIn !== undefined || editing.asking || editing.problem}
						<!-- At the start of the row under the table while its rows and columns can be
						     changed: a new item, and the field that asks for its first value.
						     Under any table, why the last change wasn't made. -->
						<div class={['au-table-edit table-edit', { inside: depth > 0 }]}>
							{#if editing.asking}
								<span class="asked">{editing.asking.label}</span>
								{#key editing.asking}
									<RenameField
										edit={editing.asking}
										ondone={() => (editing.asking = undefined)}
									/>
								{/key}
							{:else if editing.newItemIn !== undefined}
								<button
									class="secondary-button"
									onclick={editing.askItem}
								>
									{t('table.addItem')}
								</button>
							{/if}
							{#if editing.problem}
								<span
									class="problem"
									role="alert"
								>
									{editing.problem}
								</span>
							{/if}
						</div>
					{/if}
					{#if pickFigures}
						<!-- What the picked cells sum up to, as in a spreadsheet's status bar. -->
						<p
							class="pick-figures"
							aria-live="polite"
							{@attach tooltip(
								() => pickFigures.per && mixedTitle(pickFigures.per)
							)}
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
					{#if pagerAt.below}
						{@render pager()}
					{/if}
				</div>{/if}
		</div>
	{/if}

	<p
		class="au-table-said sr-only"
		aria-live="polite"
	>
		{said}
	</p>

	<!-- Inside the block, so they move with it when it's maximized and open above the overlay. -->
	<!-- Made only while one is open: a table nested in a cell pays nothing for its popups until then. -->
	{#if menus.menu || menus.noteEditing || filters.popup}
		<TablePopups
			{menus}
			{filters}
			{labelOf}
			formatted={(c, v) => cm.formatted(c, v).text}
			mixes={rv.mixes}
			readLimit={cm.readLimit}
			edgeText={distributionEdge}
			onfilter={(c, f) => filters.set(c, f)}
			onclosed={refocus}
		/>
	{/if}
</div>

{#snippet groupToggle(line: TreeGroup)}
	{const open = $derived(isOpen(line))}
	<!-- An empty group (a folder with nothing in it) has nothing to open: no chevron, its place kept. -->
	{const empty = $derived(line.children.length === 0)}
	<!-- Sticks at its indent, so scrolling sideways keeps the section named. -->
	<button
		class="group-toggle"
		style:left={treeIndent(line.depth)}
		aria-expanded={empty ? undefined : open}
		onclick={() => {
			if (!empty) toggleGroup(line);
		}}
	>
		<span class={['group-chevron', { empty }]}>
			<IconChevronRight
				class="chevron line-icon {open ? 'open' : ''}"
				aria-hidden="true"
			/>
		</span>
		<span
			class={['key-path group-label', { flagged: line.flagged }]}
			{@attach tooltip(() => groupNote(line))}
		>
			{line.label.join(' › ')}
		</span>
		<span class="group-size">
			{t(pivot ? 'table.groupKeys' : 'common.itemCount', {
				count: line.size,
				n: fmtCount(line.size)
			})}
		</span>
		{#if line.flagged}
			{const flagged = $derived({ n: fmtCount(line.flagged) })}
			<span class="badge changed group-flagged">
				{pivot === 'missing'
					? t('table.groupMissing', flagged)
					: t('table.groupDiffer', flagged)}
			</span>
		{/if}
		{#if line.wrong}
			<span class="badge bad group-flagged">
				{t('table.groupWrongPlaceholders', {
					count: line.wrong,
					n: fmtCount(line.wrong)
				})}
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
				class={['group-cell group-name', { pinned: !!pinStart(c) }]}
				style:left={pinStart(c)}
				style:padding-left={treeIndent(line.depth)}
			>
				{@render groupToggle(line)}
			</td>
		{:else}
			{const sub = $derived(subtotals[i])}
			<td
				data-key={c}
				data-aggregate={sub?.fn}
				class={[
					'au-subtotal group-cell group-total',
					{
						right:
							cm.numeric[i] || sub?.fn === 'count' || sub?.fn === 'distinct',
						pinned: !!(pinStart(c) || pinEnd(c))
					}
				]}
				style:left={pinStart(c)}
				style:right={pinEnd(c)}
			>
				{sub?.text ?? ''}
				{#if sub?.leftOut}
					<span
						class="au-counted"
						{@attach tooltip(() =>
							totalTitle(sub, aggLabel(sub.fn, c), fmtCount)
						)}
					>
						{countedOf(sub.leftOut, fmtCount)}
					</span>
				{/if}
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

{#snippet dataRow(line: TreeNode & { kind: 'leaf' }, slot: number)}
	{const row = $derived(line.row)}
	{const detailed = $derived(
		cm.details.filter((c) => editing.detailShown(row, c))
	)}
	<tr
		class={[
			'au-row',
			{
				'au-has-detail': detailed.length > 0,
				'au-differs': rv.diffs && (differs(row) || rv.isWrong(row)),
				'au-selected': sel.selected.has(row.key),
				'au-active': cursorOn && sel.active === row.key,
				'au-open': openRow === String(row.key)
			}
		]}
		data-depth={line.depth}
		aria-rowindex={rowIndex(slot)}
		aria-current={openRow === String(row.key) ? 'true' : undefined}
		data-row={row.key}
		data-path={pivot || placeOf ? undefined : pathAttr(s, [...path, row.key])}
		id={cursorOn ? rowId(row.key) : undefined}
		aria-selected={sel.on ? sel.selected.has(row.key) : undefined}
		onclickcapture={(e) =>
			runClick(e, menus.commandsOn(row.key), editing.editOn(row.key))}
		onauxclickcapture={(e) =>
			runClick(e, menus.commandsOn(row.key), editing.editOn(row.key))}
		onmousedown={(e) => sel.holdText(e)}
		onclick={(e) => {
			if (editing.press(e)) return e.stopPropagation();
			sel.clickRow(e, row);
			editing.openByClick(e);
		}}
		onkeydown={(e) =>
			runKey(e, menus.commandsOn(row.key), editing.editOn(row.key))}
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
		<!-- Opens a cell's text in the row below: in the room before the text (.au-td-text), as tall as the
		     cell, so the text beside it stays a place to click, select and change. Shows while the text is
		     cut (clamped.ts), and to close it again; `always` for a list or a record written as text. -->
		{#snippet openArrow(row: Row, c: ColumnKey, text: string, always = false)}
			{const open = $derived(cellModel.cellOpen(row, c))}
			<button
				class={['au-open-below', { 'au-shown': always || (open && !pivot) }]}
				aria-expanded={open}
				aria-label={t('cell.openTextNamed', { text: cutText(text, 40) })}
				{@attach tooltip(() => (open ? t('common.close') : t('cell.openText')))}
				onclick={(e) => editing.pressToggle(e, row, c)}
			>
				<SpriteIcon
					name="chevron-right"
					class="au-expand-chevron line-icon"
				/>
			</button>
		{/snippet}
		<!-- One cell; the loops below render the pinned columns and the window's, without a block
		     per cell to tell a column from a spacer (thousands of them, in nested tables). -->
		{#snippet dataCell(c: ColumnKey, i: number)}
			{const f = $derived(cellModel.cellFacts(line, c, i))}
			{const v = $derived(f.v)}
			{const shows = $derived(f.shows)}
			{const field = $derived(editing.at(row, c))}
			<!-- A text's cell marks whether it is cut; any other value shows whole, or cuts itself (ellipsis.ts). -->
			{#snippet plainValue()}
				{const isText = $derived(shows.as === 'long' || shows.as === 'text')}
				<Primitive
					key={f.key}
					heldAs={c}
					value={v}
					text={f.shown?.text}
					title={f.shown?.title}
					parent={f.parent}
					path={f.path}
					fieldOptions={f.fieldOptions}
					{depth}
					clamp
					summary={shows.as === 'long'}
					marksCut={isText}
					oncut={isText ? cellModel.openWhenCut(row.key, c) : undefined}
				/>
			{/snippet}
			<!-- --value / --t (0 = column min, 1 = max) let custom CSS color-code numbers. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<svelte:element
				this={c === rowHeading ? 'th' : 'td'}
				scope={c === rowHeading ? 'row' : undefined}
				data-key={c}
				data-path={f.dataPath}
				aria-colindex={colIndexes?.get(c)}
				{@attach tooltip(
					() =>
						[
							c === KEY_COLUMN ? cellModel.keyNote(row) : undefined,
							f.invalid,
							f.worked,
							f.readonly,
							f.keyMark?.text,
							f.wrong,
							f.passed,
							f.expected,
							f.note
						]
							.filter(Boolean)
							.join('\n') || undefined
				)}
				class={[
					`au-td ${f.layout} ${f.pins.class}`,
					{
						'au-invalid': !!f.invalid,
						'au-worked': !!f.worked,
						'au-readonly': !!f.readonly,
						'au-repeated': f.keyMark?.kind === 'repeated',
						'au-key-note': f.keyMark?.kind === 'note',
						'au-scaled': f.scaled,
						'au-diff': f.diff,
						'au-wraps': f.wraps,
						'au-wrong-placeholders': !!f.wrong,
						'au-passed': !!f.passed,
						'au-expected': !!f.expected,
						'au-picked-column': sel.columns.has(c),
						'au-active-cell':
							cursorOn && sel.active === row.key && sel.activeColumn === c,
						'au-sized': !!widths.widthOf(c),
						'au-editing-cell': !!field,
						'au-td-text':
							f.textRoom
							|| (editing.able
								&& shows.as === 'complex'
								&& typeof v === 'string'),
						'au-opens-whole':
							shows.as === 'joined'
							|| (!editing.able && (shows.as === 'text' || shows.as === 'long'))
					}
				]}
				oncontextmenu={(e) =>
					menus.columnMenu(e, c, v ?? null, row.cells, row.key)}
				style:--value={f.number}
				style:--t={f.pos === undefined ? undefined : f.pos.toFixed(4)}
				style:--scale-bg={f.scaleBg}
				style:padding-left={f.treeIndent}
				style={f.pins.style}
				dir={f.layout === 'au-td-num' ? undefined : 'auto'}
			>
				{#if f.was}
					<!-- What the cell held before, struck through, ahead of what it holds now. -->
					<span
						class="au-was was"
						{@attach tooltip(() => t('table.before'))}
					>
						{cellModel.wasText(row, c)}
					</span>
				{/if}
				{#if f.wrong}
					<!-- What is wrong is the cell's tooltip too. -->
					<span
						class="wrong-mark"
						role="img"
						aria-label={t('table.wrongPlaceholdersMark', { problems: f.wrong })}
					>
						<IconTriangleAlert
							class="line-icon"
							aria-hidden="true"
						/>
					</span>
				{/if}
				<!-- Over the cell's content, which stays: the column keeps its width. -->
				{#if field && !field.below}
					<RenameField
						edit={field}
						ondone={editing.close}
					/>
				{/if}
				{#if shows.as === 'treeKey'}
					{const keyShown = $derived(
						line.label.length ? line.label.join(' › ') : t('table.rootValue')
					)}
					<!-- The group lines above carry the rest of the path. -->
					<span
						class="key-path"
						{@attach tooltip(() =>
							keyShown === String(row.key) ? undefined : String(row.key)
						)}
					>
						{keyShown}
					</span>
				{:else if shows.as === 'missing'}
					<!-- The cell is tinted (td:has(.missing)); the icon says what the tint means. -->
					<span
						class="au-missing missing"
						role="img"
						aria-label={t('common.missing')}
						{@attach tooltip(() => t('table.missingCellTitle'))}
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
					{const open = $derived(cellModel.cellOpen(row, c))}
					<!-- A reference reads as a link to what it names, and opens it in the row below. -->
					<button
						class="au-expand au-ref"
						aria-expanded={open}
						{@attach tooltip(() =>
							t(open ? 'table.refCloseTitle' : 'table.refOpenTitle', {
								ref: refOf(v) ?? (typeof v === 'string' ? v : '')
							})
						)}
						onclick={(e) => editing.pressToggle(e, row, c)}
					>
						<SpriteIcon
							name="chevron-right"
							class="au-expand-chevron line-icon"
						/>
						{shows.ref.name}
					</button>
				{:else if shows.as === 'long' || shows.as === 'text'}
					<!-- Two lines here, all of it in the row below. -->
					<span class="au-long">
						{@render openArrow(row, c, f.shown?.text ?? String(v))}
						{@render plainValue()}
					</span>
				{:else if shows.as === 'image'}
					{const open = $derived(cellModel.cellOpen(row, c))}
					{const o = $derived(v as Record<string, unknown>)}
					<!-- An object that wraps an image ({ url, width, height }) shows as the image; the rest
					     opens below. -->
					<span class="au-image-object">
						<Primitive
							key="{f.key}.{shows.image}"
							value={o[shows.image]}
							parent={o}
							clamp
						/>
						<button
							class="au-expand"
							aria-expanded={open}
							{@attach tooltip(() =>
								open ? t('common.close') : t('cell.openImageFields')
							)}
							onclick={(e) => editing.pressToggle(e, row, c)}
						>
							<SpriteIcon
								name="chevron-right"
								class="au-expand-chevron line-icon"
							/>
						</button>
					</span>
				{:else if shows.as === 'complex'}
					{const open = $derived(cellModel.cellOpen(row, c))}
					{const list = $derived(Array.isArray(unwrap(v)))}
					{const summary = $derived(
						c === GROUP_ROWS && Array.isArray(v)
							? t('common.itemCount', {
									count: v.length,
									n: fmtCount(v.length)
								})
							: summarize(v, cm.columnOptions.get(c)?.title, s.format.locale)
					)}
					{const form = $derived(
						list ? undefined : cellModel.formOf(row, c, summary)
					)}
					{#snippet label()}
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
					{/snippet}
					{#if editing.able && typeof v === 'string'}
						<!-- A list or a record written as text is text to change: only the arrow opens it. -->
						{@render openArrow(row, c, summary, true)}
						<span class="string-label">{@render label()}</span>
					{:else}
						<!-- An object reads { its title }, a list [ its count ]: what opens, before it does. The
						     chevron says it opens, and turns as it does: the brackets alone read as text. -->
						<button
							class="au-expand"
							aria-expanded={open}
							onclick={(e) => editing.pressToggle(e, row, c)}
						>
							<SpriteIcon
								name="chevron-right"
								class="au-expand-chevron line-icon"
							/>
							{@render label()}
						</button>
					{/if}
				{:else if shows.as === 'joined'}
					<span class="au-long">
						{@render openArrow(row, c, shows.list)}
						<Primitive
							value={shows.list}
							fieldOptions={{ ...f.fieldOptions, format: 'text' }}
							{depth}
							clamp
							marksCut
							oncut={cellModel.openWhenCut(row.key, c)}
						/>
					</span>
				{:else if shows.as === 'list'}
					<!-- A joined list: each item as shown in its field (a date in the reader's format). -->
					<Primitive
						value={shows.list}
						fieldOptions={{ ...f.fieldOptions, format: 'text' }}
						{depth}
						clamp
					/>
				{:else if shows.as === 'primitive'}
					{@render plainValue()}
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
							items={gathered?.itemsOf(row.key, c)}
						/>
					{/key}
				{/if}
				{#if f.delta}
					{const d = $derived(f.delta)}
					<!-- How far a changed number moved: up green, down red. -->
					<span class={['au-delta delta', { up: d.up }]}>
						{d.text}
					</span>
				{/if}
				{#if c === KEY_COLUMN && rv.notCompared(row)}
					<span class="au-not-compared not-compared">
						{t('compare.notCompared')}
					</span>
				{/if}
				{#if f.note}
					<span
						class="au-note-mark note-mark"
						role="img"
						aria-label={t('notes.note')}
					>
						<IconNote
							class="icon"
							aria-hidden="true"
						/>
					</span>
				{/if}
			</svelte:element>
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
	{const openCol = $derived(cellModel.openColumn(row))}
	<!-- Made again for each row, as its cells' views are: what opens below belongs to its row. -->
	{#key row.key}
		{#if detailed.length}
			<!-- Detail columns in full, across the table; held to the visible width as it scrolls. -->
			<tr
				class={[
					'au-detail',
					{
						'au-selected': cardGrid && sel.on && sel.selected.has(row.key),
						'au-active': cardGrid && sel.on && sel.active === row.key
					}
				]}
				data-row={row.key}
			>
				<!-- A detail's column menu, as its heading would open it: the detail has no heading. -->
				<td
					colspan={span}
					style:padding-left={rv.treeOn
						? treeIndent(line.depth, 1.125)
						: undefined}
					oncontextmenu={(e) => {
						// A table inside the detail has opened its own menu.
						if (e.defaultPrevented) return;
						const c = (e.target as Element)
							.closest('.details > [data-key]')
							?.getAttribute('data-key');
						if (c)
							menus.columnMenu(
								e,
								columnKey(c),
								row.cells[c] ?? null,
								row.cells,
								row.key
							);
					}}
				>
					{#if cardGrid && (sel.on || showIndex)}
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
							<!-- A column whose label is off gives its value the label's room; screen readers
							     still hear the label. -->
							{const unlabeled = $derived(
								!!cm.columnOptions.get(c)?.labelHidden
							)}
							{#snippet label()}
								<FieldIcon kind={cm.detailKinds.get(c)} />{@render sumText(
									cm.headers[cm.columns.indexOf(c)]
								)}
							{/snippet}
							{#snippet detailValue()}
								<!-- Named by its path as a cell is, for a find to mark its match; a nested value's
								     fields carry their own. -->
								{const plain = $derived(isPrimitive(row.cells[c]))}
								{const field = $derived(editing.at(row, c))}
								{const press = (e: MouseEvent) => editing.pressIn(e, row, c)}
								{const readonly = $derived(
									plain && editing.able
										? cellModel.readonlyTitle(row, c)
										: undefined
								)}
								<!-- The button in it is the keyboard's way to the same click. -->
								<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
								<span
									class={[
										'detail-value',
										{
											note: c === NOTE_COLUMN,
											labeled: cm.details.length > 1 || cm.isClosedDetail(c),
											'au-changeable': plain && editing.able,
											'au-readonly': !!readonly
										}
									]}
									{@attach tooltip(() => readonly)}
									onclick={plain ? press : undefined}
									data-path={isPrimitive(row.cells[c]) && (!pivot || placeOf)
										? pathAttr(s, cellModel.cellPath(row, c))
										: undefined}
								>
									{#if field}
										<RenameField
											edit={field}
											ondone={editing.close}
										/>
									{:else if plain}
										<Primitive
											key={cellModel.primitiveKey(row, c)}
											heldAs={c}
											value={row.cells[c]}
											parent={parentOf(row, c)}
											path={cellModel.cellPath(row, c)}
											fieldOptions={cm.columnOptions.get(c)}
											open
										/>
										{#if editing.able && !readonly}
											{@render changeButton(cm.labelOf(c), row.cells[c])}
										{/if}
									{:else}
										<Value
											value={row.cells[c]}
											key={c}
											parent={row.cells}
											path={cellModel.cellPath(row, c)}
											fieldOptions={cm.columnOptions.get(c)}
											depth={depth + 1}
											items={gathered?.itemsOf(row.key, c)}
											alone={!pivot}
										/>
									{/if}
								</span>
							{/snippet}
							{#if cm.isClosedDetail(c)}
								<!-- Closed under its heading, one click away: text read now and then, such as a
								     stack trace. A find with a match inside opens it (the reveal effect). -->
								<details
									data-key={c}
									class="closed-detail"
									open={cellModel.detailOpen(row.key, c)}
									ontoggle={(e) =>
										cellModel.openDetail(row.key, c, e.currentTarget.open)}
								>
									<summary class="detail-label">{@render label()}</summary>
									{@render detailValue()}
								</details>
							{:else}
								<div
									data-key={c}
									class={{
										structured: cellModel.isStructure(row.cells[c], c),
										unlabeled
									}}
								>
									{#if cm.details.length > 1 || cm.cards}
										<span class={['detail-label', unlabeled && 'sr-only']}>
											{@render label()}
										</span>
									{/if}
									{@render detailValue()}
								</div>
							{/if}
						{/each}
					</div>
				</td>
			</tr>
		{/if}
		{#if openCol !== undefined && pivot}
			<!-- A comparison opens the whole row: each column's value under its own header. -->
			<OpenedRow
				{row}
				{path}
				{depth}
				optionsOf={(c) => cm.columnOptions.get(c)}
				compared={{ strip, selecting: sel.on, pins }}
			/>
		{:else if openCol !== undefined}
			{const ref = $derived(cellModel.refTarget(row.cells[openCol], openCol))}
			{const field = $derived(editing.at(row, openCol))}
			<OpenedRow
				{row}
				{path}
				{depth}
				optionsOf={(c) => cm.columnOptions.get(c)}
				open={{
					column: openCol,
					span,
					width: boxWidth,
					ref,
					at: ref?.path ?? cellModel.cellPath(row, openCol),
					long: !ref && cellModel.opensAsText(row.cells[openCol], openCol),
					field: field?.below
						? { edit: field, ondone: editing.close }
						: undefined,
					onpress: (e) => editing.pressIn(e, row, openCol),
					key: cellModel.primitiveKey(row, openCol),
					parent: parentOf(row, openCol),
					items: gathered?.itemsOf(row.key, openCol)
				}}
			/>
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
			/* A chart over the table (heatmap, histogram, scatter, candles, treemap) takes the
			   toolbar's inset, rather than touching the pane's edge. */
			& > :global(figure) {
				padding: 0.5rem 0.5rem 0;
			}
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
			font-weight: var(--weight-medium);
			color: var(--color-muted);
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
			--row-bg: color-mix(in oklab, var(--color-subtle) 50%, var(--body-bg));
			background-color: var(--row-bg);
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
			&.empty {
				visibility: hidden;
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
		/* The name reads stronger than the count beside it. */
		.group-label {
			color: var(--color-ink-soft);
			&.flagged {
				color: var(--color-ink);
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
		/* At the start of the row under a table whose rows and columns can be changed: Add item, or
		   the field that asks for a value or a name, with what went wrong beside it. The pager keeps
		   to the row's end; the picked cells' figures, when there, take the room between. */
		.pager-row:has(> .table-edit) {
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
		}
		/* In a section, off its frame's edge. */
		.table-edit.inside {
			margin-block-end: 0.5rem;
		}
		.table-edit {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			font-size: var(--text-sm);
			&:not(:has(+ .pick-figures)) {
				margin-inline-end: auto;
			}
		}
		.table-edit .asked {
			color: var(--color-muted);
		}
		.table-edit .problem {
			color: var(--color-bad-ink);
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
		/* The cell whose field is open: the field lies over it (RenameField). A pinned cell sticks,
		   which places it already. */
		.au-editing-cell:not(.pinned) {
			position: relative;
		}
		/* Two sides compared: where one is too narrow, a value with spaces wraps rather than be cut. */
		.two-sides
			:global(tr.au-row > .au-td :is(.au-date, .au-aligned, .chips, .au-chip)) {
			white-space: normal;
		}
		/* A chip that wraps grows with its lines; one that fits keeps its height. */
		.two-sides :global(tr.au-row > .au-td .au-chip) {
			height: auto;
			min-height: var(--inline-height);
			max-width: 100%;
			padding-bottom: calc((var(--inline-height) - 1cap) / 2);
			border-radius: calc(var(--inline-height) / 2);
			line-height: 1.5;
		}
		/* A compared value one side lacks: the cell tinted as a change, its icon in the change's ink. */
		td:has(> .missing) {
			background-color: var(--color-changed-soft);
		}
		.missing {
			color: var(--color-changed-ink);
		}
		/* A translation whose placeholders are wrong: its mark in the padding kept for it, whatever the text
		   beside it does (wraps, is a button, is cut to two lines). */
		.wrong-mark {
			float: inline-start;
			margin-inline-end: 0.375rem;
			color: var(--color-bad-ink);
		}
		.string-label {
			display: inline-flex;
			align-items: baseline;
			gap: 0.125rem;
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
			font-weight: var(--weight-medium);
			color: var(--color-muted);
		}
		/* A box for the card's grid; on a line it lays out as if it weren't there. */
		.detail-value {
			display: contents;
			/* Told apart from the label beside it, which is muted as the whole line is. */
			&.labeled {
				color: var(--color-ink);
			}
			/* A description, quieter than the values it explains. */
			&.note {
				color: var(--color-muted);
			}
		}
		/* A closed detail: its heading opens it, the value goes on the lines under it. */
		.closed-detail {
			& > summary {
				width: fit-content;
				cursor: pointer;
			}
			&[open] > summary {
				margin-bottom: 0.125rem;
			}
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
				--page-bg: var(--color-surface);
				background-color: var(--page-bg);
				& > div {
					display: grid;
					grid-template-columns: subgrid;
					grid-column: 1 / -1;
				}
				& > details {
					grid-column: 1 / -1;
				}
				& > div.unlabeled > .detail-value {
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
		/* Cards side by side: at most --cards-per-row on a line, fewer where each would be
		   narrower than 16rem. The rows above the cards, and their own checkbox cells, don't show:
		   a card carries its checkbox and index in its corner. */
		/* No number set: as many on a line as fit, each at least 16rem; a page of fewer cards shares the width. */
		.au-cards-grid.au-cards-fit > tbody {
			grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		}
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
	}
</style>
