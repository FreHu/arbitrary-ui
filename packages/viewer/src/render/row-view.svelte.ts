/* eslint-disable svelte/prefer-svelte-reactivity -- the Maps and Sets here are derived values, built whole and never changed in place */
import { untrack } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	applyFilters,
	columnValueKeys,
	filterFromHint,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import { pageSizeOf, type Hint } from '@arbitrary-ui/core/infer/hints';
import {
	isComparedColumn,
	KEY_COLUMN,
	type ColumnKey,
	type PivotKind,
	type Row,
	type RowKey
} from '@arbitrary-ui/core/infer/shape';
import {
	aggregate,
	notAmounts,
	commonFields,
	sortRows,
	type SortDir,
	sampleOf
} from '@arbitrary-ui/core/infer/table';
import {
	buildTree,
	visibleNodes,
	type TreeGroup,
	type TreeNode
} from '@arbitrary-ui/core/infer/tree';
import { formatDerived, formatValue } from '@arbitrary-ui/core/infer/values';
import { currencyOf } from '@arbitrary-ui/core/infer/money';
import type { ColumnModel } from './column-model.svelte';
import type { CompareRules } from '@arbitrary-ui/core/infer/compare';
import { flaggedCount, notCompared, pivotDiffs } from './comparison';
import type { RenderSettings } from './context';
import { ColumnFilters } from './filters.svelte';
import { TableSearch } from './table-search.svelte';
import { PAGE_SIZES, toggleIn, type Total } from './table-view';

/** What a table hands its rows: its columns, its hints, and what a comparison or diff adds. */
export interface RowViewHost {
	columns: ColumnModel;
	hint: () => Hint | undefined;
	pivot: () => PivotKind | false;
	/** Pivot only: each row key's path segments, for showing keys as a tree. */
	segments: () => Map<string, string[]> | undefined;
	/** Pivot only: what the comparison lets pass as the same (the `compare` hints). */
	compareRules: () => CompareRules | undefined;
	/** A diff's changed cells, by row: what each held before. */
	previous: () => Map<RowKey, Record<string, unknown>> | undefined;
	/** A diff's rows only one side has: totals count them on that side only. */
	onlyIn: () => Map<RowKey, 'before' | 'after'> | undefined;
	settings: RenderSettings;
	/** A count as the reader's language writes it. */
	count: (n: number) => string;
}

/**
 * The rows a table shows: searched, filtered, differences only, sorted, as a tree of keys, and
 * paged; and the totals over what matched. Reads the columns from the ColumnModel; what to do
 * with the screen (scrolling, focus, maximizing) stays with the table.
 */
export class RowView {
	#host: RowViewHost;

	query = $state('');
	/** The reader's sort; unset follows the hints', `null` is none. */
	sort = $state<{ column: ColumnKey; dir: SortDir } | null>();
	pageSize = $state(25);
	page = $state(0);
	differencesOnly = $state(false);
	/** Pivot keys as a tree of their path segments; off when the key column is hidden. */
	treeMode = $state(true);
	/** Groups the user flipped away from their default state. */
	readonly toggled = new SvelteSet<string>();
	/** Per-column filters (the header's funnel) and the popup that edits one. */
	readonly filters: ColumnFilters;
	// Search goes over the table's own rows, so its index lasts while column filters come and go;
	// they and the differences toggle narrow what it matched. A big table's matches stream in.
	readonly #search = new TableSearch();

	constructor(host: RowViewHost) {
		this.#host = host;
		const cm = host.columns;
		let hinted = untrack(() => pageSizeOf(host.hint()));
		this.pageSize = untrack(() => hinted ?? this.defaultPageSize());
		// A hint that changes its size, or drops it, wins over the reader's pick; other hint edits
		// leave the pick alone.
		$effect(() => {
			const size = pageSizeOf(host.hint());
			if (size === hinted) return;
			hinted = size;
			this.pageSize = size ?? untrack(() => this.defaultPageSize());
		});
		// The reader's default changing moves the tables that still have the default, not the ones
		// where they picked a size.
		let defaulted = untrack(() => this.defaultPageSize());
		$effect(() => {
			const next = this.defaultPageSize();
			untrack(() => {
				if (hinted === undefined && this.pageSize === defaulted)
					this.pageSize = next;
				defaulted = next;
			});
		});
		$effect(() => () => this.#search.stop());
		this.filters = new ColumnFilters({
			available: () => cm.available,
			rows: () => cm.rows,
			kindOf: (c) => cm.kindOf(c),
			format: () => host.settings.format,
			shown: (c, v, cells) =>
				formatValue(c, v, cells, host.settings.format, cm.columnHints.get(c))
					.text,
			hinted: () => this.#hintedFilters
		});
	}

	/**
	 * The reader's pick, else: a pivot's tree pages by many lines, any other table by 25, which most
	 * fit on one page.
	 */
	defaultPageSize() {
		return (
			this.#host.settings.paging?.pageSize
			?? (this.#host.pivot() && this.#host.segments() ? 100 : 25)
		);
	}

	readonly pageSizes = $derived.by(() =>
		[...new Set([...PAGE_SIZES, this.pageSize])].sort((a, b) => a - b)
	);

	setSort(column: ColumnKey | undefined, dir: SortDir = 'asc') {
		this.sort = column ? { column, dir } : null;
		this.page = 0;
	}

	toggleSort(column: ColumnKey) {
		const on = this.activeSort;
		if (on?.column !== column) this.setSort(column);
		else this.setSort(on.dir === 'asc' ? column : undefined, 'desc');
	}

	/**
	 * Pivot only: per row, the cells worth a look. A `differs` pivot flags values that disagree
	 * with the majority; a `missing` pivot (translations) flags the columns lacking the key.
	 */
	readonly diffs = $derived.by(() => {
		const pivot = this.#host.pivot();
		const cm = this.#host.columns;
		return pivot
			? pivotDiffs(
					cm.rows,
					cm.columns.filter(isComparedColumn),
					pivot,
					this.#host.compareRules(),
					this.#host.segments()
				)
			: undefined;
	});

	notCompared = (r: Row) =>
		notCompared(r, this.#host.compareRules(), this.#host.segments());

	readonly diffCount = $derived(this.diffs ? flaggedCount(this.diffs) : 0);
	differs = (r: Row) => (this.diffs?.get(r.key)?.size ?? 0) > 0;
	/** The toggle names what a translation pivot lacks, or where environments differ. */
	readonly diffToggleLabel = $derived.by(() => {
		const missing = this.#host.pivot() === 'missing';
		if (this.diffCount === 0)
			return missing ? t('table.nothingMissing') : t('table.noDifferences');
		const n = this.#host.count(this.diffCount);
		return missing
			? t('table.missingOnly', { n })
			: t('table.differencesOnly', { n });
	});

	/** The filters the column hints open the table with. */
	readonly #hintedFilters: ReadonlyMap<ColumnKey, ColumnFilter> = $derived.by(
		() => {
			const cm = this.#host.columns;
			return new Map(
				cm.available.flatMap((c) => {
					const h = cm.columnHints.get(c)?.filter;
					const f =
						h
						&& filterFromHint(h, cm.kindOf(c), () =>
							columnValueKeys(cm.rows, c)
						);
					return f ? [[c, f] as const] : [];
				})
			);
		}
	);

	readonly searched = $derived.by(() =>
		this.#search.results(
			this.#host.columns.rows,
			this.#host.columns.columns,
			this.query,
			this.#host.settings.format
		)
	);

	/** The rows matching the search, the filters and the differences toggle. */
	readonly filtered = $derived.by(() =>
		applyFilters(
			this.differencesOnly && this.diffs
				? this.searched.rows.filter(this.differs)
				: this.searched.rows,
			this.filters.active,
			this.#host.settings.format.timeZone
		)
	);

	/** Whether the column's matching rows mix currencies, so their sum adds unlike amounts. */
	mixedMoney = (c: ColumnKey) =>
		this.#host.columns.mixedMoney(c, this.filtered);

	/** A diff's matching rows as each side has them, for totals that compare. */
	readonly #sides = $derived.by(() => {
		const previous = this.#host.previous();
		const onlyIn = this.#host.onlyIn();
		return (
			previous
			&& onlyIn && {
				after: this.filtered.filter((r) => onlyIn.get(r.key) !== 'before'),
				before: this.filtered
					.filter((r) => onlyIn.get(r.key) !== 'after')
					.map((r) =>
						previous.has(r.key)
							? { ...r, cells: { ...r.cells, ...previous.get(r.key) } }
							: r
					)
			}
		);
	});

	/** Footer totals over every matching row, not just the visible page; a diff's over the rows after. */
	readonly totals = $derived.by((): (Total | undefined)[] | undefined => {
		const cm = this.#host.columns;
		const format = this.#host.settings.format;
		const filtered = this.filtered;
		const sides = this.#sides;
		if (!cm.columns.some((c) => cm.aggregateOf(c))) return undefined;
		const shared = commonFields(filtered);
		return cm.columns.map((c) => {
			const fn = cm.aggregateOf(c);
			if (!fn) return undefined;
			const v = aggregate(sides?.after ?? filtered, c, fn);
			if (v === undefined) return { fn, text: '—' };
			const old = sides && aggregate(sides.before, c, fn);
			if (fn === 'count' || fn === 'distinct')
				return {
					fn,
					text: formatValue('count', v, undefined, format).text,
					delta: cm.signed('count', old, v)
				};
			const hint = cm.columnHints.get(c);
			// In the kind and scale its cells settled on, not guessed again from the total's size.
			const f =
				typeof v === 'number'
					? formatDerived(c, v, sampleOf(filtered, c), shared, format, hint)
					: formatValue(c, v, shared, format, hint);
			// A money total formats differently with the first row's currency than with the shared
			// fields only when rows disagree on currency; then the sum is not one amount.
			const first =
				filtered[0] && formatValue(c, v, filtered[0].cells, format, hint);
			const mixed = f.kind === 'money' && first?.text !== f.text;
			const delta =
				mixed || cm.kindOf(c) === 'date'
					? undefined
					: cm.signed(c, old, v, shared);
			const leftOut = notAmounts(sides?.after ?? filtered, c);
			return {
				fn,
				text: f.text,
				mixed,
				...(leftOut && { leftOut }),
				delta
			};
		});
	});

	// The component outlives its data (switching examples reuses it), so state naming a column
	// the current data doesn't have is ignored rather than shown as an empty sort or detail row.
	// `null`: the reader cleared the hinted sort.
	readonly activeSort = $derived.by(() => {
		const hint = this.#host.hint();
		const hinted = hint?.sort && { column: hint.sort.by, dir: hint.sort.dir };
		const on = this.sort === undefined ? hinted : this.sort;
		return on && this.#host.columns.columns.includes(on.column)
			? on
			: undefined;
	});

	/** The column whose filter shows only duplicates, if any. */
	readonly #dupColumn = $derived.by(
		() => [...this.filters.active].find(([, f]) => f.kind === 'duplicates')?.[0]
	);

	/** The sorted column's rows mix currencies, so they sort by currency, then by amount. */
	readonly sortedByCurrency = $derived(
		!!this.activeSort && this.mixedMoney(this.activeSort.column)
	);

	readonly sorted = $derived.by(() => {
		const on = this.activeSort;
		if (on)
			return sortRows(
				this.filtered,
				on.column,
				on.dir,
				this.sortedByCurrency ? (r) => currencyOf(r.cells) : undefined,
				this.#host.settings.format.locale
			);
		// Duplicates found: sorted by that column, so each value's rows sit together.
		if (this.#dupColumn)
			return sortRows(
				this.filtered,
				this.#dupColumn,
				'asc',
				undefined,
				this.#host.settings.format.locale
			);
		return this.filtered;
	});

	readonly treeOn = $derived.by(
		() =>
			!!this.#host.pivot()
			&& !!this.#host.segments()
			&& this.treeMode
			&& this.#host.columns.columns.includes(KEY_COLUMN)
	);

	readonly tree = $derived.by(() => {
		if (!this.treeOn) return undefined;
		const segments = this.#host.segments();
		return buildTree(
			this.sorted,
			(r) => segments?.get(String(r.key)) ?? [String(r.key)],
			this.differs
		);
	});

	/**
	 * Groups with something to look at start open: all of them when the result is small or
	 * searched, else the top level. Groups where nothing differs start closed.
	 */
	#openByDefault = (g: TreeGroup) =>
		!!this.query
		|| (g.flagged > 0 && (this.sorted.length <= 200 || g.depth === 0));

	isOpen = (g: TreeGroup) => this.#openByDefault(g) !== this.toggled.has(g.id);
	toggleGroup = (g: TreeGroup) => toggleIn(this.toggled, g.id);
	/** What gets paged: tree lines, or plain rows. */
	readonly lines = $derived.by((): TreeNode[] =>
		this.tree
			? visibleNodes(this.tree, this.isOpen)
			: this.sorted.map((row) => ({
					kind: 'leaf',
					row,
					label: [],
					depth: 0
				}))
	);

	readonly groupCount = $derived.by(() =>
		this.tree
			? visibleNodes(this.tree, () => true).filter((n) => n.kind === 'group')
					.length
			: 0
	);

	readonly pageCount = $derived(
		Math.max(1, Math.ceil(this.lines.length / this.pageSize))
	);

	readonly current = $derived(Math.min(this.page, this.pageCount - 1));
	readonly visible = $derived(
		this.lines.slice(
			this.current * this.pageSize,
			(this.current + 1) * this.pageSize
		)
	);

	readonly rangeText = $derived.by(() => {
		const fmt = this.#host.count;
		const n = this.lines.length;
		if (this.pageCount > 1) {
			const first = this.current * this.pageSize + 1;
			const last = Math.min(n, (this.current + 1) * this.pageSize);
			return t('table.range', {
				first: fmt(first),
				last: fmt(last),
				total: fmt(n)
			});
		}
		// The data's size, not what's open: opening a section doesn't change it.
		const rows = { count: this.sorted.length, n: fmt(this.sorted.length) };
		return this.groupCount
			? t('table.rowsInGroups', {
					...rows,
					groupCount: this.groupCount,
					groups: fmt(this.groupCount)
				})
			: t('count.rows', rows);
	});
}
