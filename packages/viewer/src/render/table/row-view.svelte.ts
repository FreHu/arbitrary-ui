import { SvelteSet } from 'svelte/reactivity';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	applyFilters,
	type ColumnFilter
} from '@arbitrary-ui/core/infer/filters';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import {
	columnKey,
	isComparedColumn,
	type ColumnKey,
	type PivotKind,
	type Row,
	type RowKey
} from '@arbitrary-ui/core/infer/shape';
import {
	aggregate,
	compareValues,
	leftOutOf,
	commonFields,
	sortRows,
	valuesNeeded,
	type Aggregate,
	type SortDir
} from '@arbitrary-ui/core/infer/table';
import {
	buildTree,
	visibleNodes,
	type IsBranch,
	type TreeGroup,
	type TreeNode
} from '@arbitrary-ui/core/infer/shapes/tree';
import { currencyOf } from '@arbitrary-ui/core/infer/values/money';
import { amountOf } from '@arbitrary-ui/core/infer/guards';
import type { ColumnModel } from './column-model.svelte';
import type { CompareRules } from '@arbitrary-ui/core/infer/compare';
import { flaggedCount, notCompared, pivotDiffs } from './comparison';
import type { RenderSettings } from '../context';
import { ColumnFilters } from './filters.svelte';
import { TableSearch } from './table-search.svelte';
import { filtersFromOptions, totalText } from './table-figures';
import { Paged } from './paged.svelte';
import { EXPAND_LEVELS } from '../expand-levels';
import { toggleIn, type Total } from './table-view';
import { problemText } from '../formula/formula-words';
import type { FormulaProblem } from '@arbitrary-ui/core/infer/formula/table';

export interface TreeSource {
	column: ColumnKey;
	segments: (r: Row) => string[];
	/** Tells whether a row stands for a group with nothing in it (an empty folder) rather than a line. */
	isBranch?: IsBranch;
}

/** Sets how long typing in the search box pauses before the rows are searched. */
const SEARCH_PAUSE_MS = 150;

/** Lists the rows under `n`: itself for a row, every row below for a group. */
const leavesOf = (n: TreeNode): Row[] =>
	n.kind === 'leaf' ? [n.row] : n.children.flatMap(leavesOf);

/**
 * Orders each level of a tree by `column`: a row by its cell, a group by `fn` over its rows (a
 * folder by its size), `sign` 1 for ascending; empty values last, as the table's sort puts them.
 */
function sortByTotals(
	nodes: TreeNode[],
	column: ColumnKey,
	fn: Aggregate,
	sign: 1 | -1
): TreeNode[] {
	const valued = nodes.map((n) => ({
		n:
			n.kind === 'group'
				? { ...n, children: sortByTotals(n.children, column, fn, sign) }
				: n,
		v:
			n.kind === 'leaf'
				? n.row.cells[column]
				: aggregate(leavesOf(n), column, fn)
	}));
	const empty = (v: unknown) => v === undefined || v === null || v === '';
	return valued
		.sort((a, b) =>
			empty(a.v) || empty(b.v)
				? Number(empty(a.v)) - Number(empty(b.v))
				: sign * compareValues(a.v, b.v)
		)
		.map((x) => x.n);
}

/** Describes what a table hands its rows: its columns, its options, and what a comparison or diff adds. */
export interface RowViewHost {
	columns: ColumnModel;
	fieldOptions: () => FieldOptions | undefined;
	pivot: () => PivotKind | false;
	/** Pivot only: gives each row key's path segments, for showing keys as a tree. */
	segments: () => Map<string, string[]> | undefined;
	/**
	 * Describes rows as a tree: the column that names each row in it, and each row's path segments. A
	 * pivot's keys, or the column a `tree` option names.
	 */
	tree: () => TreeSource | undefined;
	/** Pivot only: says what the comparison lets pass as the same (the `compare` options). */
	compareRules: () => CompareRules | undefined;
	/** Pivot only: gives the cells that changed as an expected change says, by row: not differences. */
	expected?: () => Map<RowKey, Record<string, string | undefined>> | undefined;
	/** Gives a diff's changed cells, by row: what each held before. */
	previous: () => Map<RowKey, Record<string, unknown>> | undefined;
	/** Lists a diff's rows only one side has: totals count them on that side only. */
	onlyIn: () => Map<RowKey, 'before' | 'after'> | undefined;
	settings: RenderSettings;
	/** Tells whether the host asks this table's tree to start open (RenderSettings.treeOpen). */
	treeOpen?: () => boolean;
	/** Writes a count in the reader's language. */
	count: (n: number) => string;
}

/**
 * Holds the rows a table shows: searched, filtered, differences only, sorted, as a tree of keys, and
 * paged; and the totals over what matched. Reads the columns from the ColumnModel; what to do
 * with the screen (scrolling, focus, maximizing) stays with the table.
 */
export class RowView {
	#host: RowViewHost;

	#typed = $state('');
	/** Holds what the rows are searched for: the box's text once typing pauses. */
	#searchedFor = $state('');
	#pause?: ReturnType<typeof setTimeout>;
	/** Holds the search box's text. */
	get query() {
		return this.#typed;
	}
	set query(text: string) {
		this.#typed = text;
		clearTimeout(this.#pause);
		// An emptied box shows every row at once; text waits, so a word typed redraws the table once.
		if (!text.trim()) this.#searchedFor = text;
		else
			this.#pause = setTimeout(
				() => (this.#searchedFor = text),
				SEARCH_PAUSE_MS
			);
	}
	/** Searches for the box's text now, without waiting for a pause: Enter. */
	searchNow() {
		clearTimeout(this.#pause);
		this.#searchedFor = this.#typed;
	}
	/** Holds the reader's sort; unset follows the options', `null` is none. */
	sort = $state<{ column: ColumnKey; dir: SortDir } | null>();
	readonly #paged: Paged;
	get pageSize() {
		return this.#paged.size;
	}

	set pageSize(size: number) {
		this.#paged.size = size;
	}

	get page() {
		return this.#paged.page;
	}

	set page(page: number) {
		this.#paged.page = page;
	}

	get pageSizes() {
		return this.#paged.sizes;
	}

	differencesOnly = $state(false);
	/** Shows rows as a tree of their path segments (see RowViewHost.tree); off when its column is hidden. */
	treeMode = $state(true);
	/** Holds the groups the user flipped away from their default state. */
	readonly toggled = new SvelteSet<string>();
	/** Holds the per-column filters (the header's funnel) and the popup that edits one. */
	readonly filters: ColumnFilters;
	// Search goes over the table's own rows, so its index lasts while column filters come and go;
	// they and the differences toggle narrow what it matched. A big table's matches stream in.
	readonly #search = new TableSearch();

	constructor(host: RowViewHost) {
		this.#host = host;
		const cm = host.columns;
		this.#paged = new Paged({
			fieldOptions: host.fieldOptions,
			defaultSize: () => this.defaultPageSize(),
			count: () => this.lines.length,
			format: host.count
		});
		$effect(() => () => this.#search.stop());
		this.filters = new ColumnFilters({
			available: () => cm.available,
			rows: () => cm.rows,
			kindOf: (c) => cm.kindOf(c),
			format: () => host.settings.format,
			shown: (c, v, cells) => cm.formatted(c, v, cells).text,
			fromOptions: () => this.#filtersFromOptions
		});
	}

	/**
	 * Returns the reader's pick, else: a pivot's tree pages by many lines, any other table by 25, which most
	 * fit on one page.
	 */
	defaultPageSize() {
		return (
			this.#host.settings.paging?.pageSize ?? (this.#host.tree() ? 100 : 25)
		);
	}

	/** Holds the columns that order rows the sort leaves tied, in turn. */
	thenBy = $state<{ column: ColumnKey; dir: SortDir }[]>([]);

	/**
	 * Sorts by `column` alone, or by nothing; a column already in the sort keeps its place and takes
	 * `dir`.
	 */
	setSort(column: ColumnKey | undefined, dir: SortDir = 'asc') {
		const at = this.thenBy.findIndex((k) => k.column === column);
		if (column && at >= 0)
			this.thenBy = this.thenBy.map((k, i) => (i === at ? { column, dir } : k));
		else {
			if (!column || column !== this.activeSort?.column) this.thenBy = [];
			this.sort = column ? { column, dir } : null;
		}
		this.page = 0;
	}

	toggleSort(column: ColumnKey) {
		const on = this.activeSort;
		this.thenBy = [];
		if (on?.column !== column) this.setSort(column);
		else this.setSort(on.dir === 'asc' ? column : undefined, 'desc');
	}

	/**
	 * Adds `column` to the sort, to order the rows it leaves tied: Shift+click on a heading. Again turns
	 * it descending, a third time takes it out; the next column then leads.
	 */
	addSort(column: ColumnKey) {
		const keys = this.sortKeys;
		if (!keys.length) return this.toggleSort(column);
		const at = keys.findIndex((k) => k.column === column);
		let next: { column: ColumnKey; dir: SortDir }[];
		if (at < 0) next = [...keys, { column, dir: 'asc' }];
		else if (keys[at].dir === 'asc')
			next = keys.map((k, i) => (i === at ? { column, dir: 'desc' } : k));
		else next = keys.filter((_, i) => i !== at);
		this.sort = next[0] ?? null;
		this.thenBy = next.slice(1);
		this.page = 0;
	}

	/**
	 * Pivot only: finds, per row, the cells worth a look. A `differs` pivot flags values that disagree
	 * with the majority; a `missing` pivot (translations) flags the columns lacking the key.
	 */
	readonly diffs = $derived.by(() => {
		const pivot = this.#host.pivot();
		const cm = this.#host.columns;
		if (!pivot) return undefined;
		const diffs = pivotDiffs(
			cm.rows,
			cm.columns.filter(isComparedColumn),
			pivot,
			this.#host.compareRules(),
			this.#host.segments()
		);
		const expected = this.#host.expected?.();
		if (!expected?.size) return diffs;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a derived value, built whole and never changed in place
		return new Map(
			[...diffs].map(([key, cells]) => {
				const met = expected.get(key);
				return [
					key,
					met
						? // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a derived value, built whole and never changed in place
							new Set([...cells].filter((c) => !Object.hasOwn(met, c)))
						: cells
				];
			})
		);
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

	/** Holds the filters the column options open the table with. */
	readonly #filtersFromOptions: ReadonlyMap<ColumnKey, ColumnFilter> =
		$derived.by(() => {
			const cm = this.#host.columns;
			return filtersFromOptions(
				cm.available,
				cm.rows,
				(c) => cm.columnOptions.get(c),
				(c) => cm.kindOf(c)
			);
		});

	readonly searched = $derived.by(() =>
		this.#search.results(
			this.#host.columns.rows,
			this.#host.columns.columns,
			this.#searchedFor,
			this.#host.settings.format,
			// What the table shows with its options: a renamed value is found by its name.
			this.#host.columns.columnOptions
		)
	);

	/** Stops the search still going through the rows; what it found so far stays. */
	stopSearch() {
		this.#search.halt();
	}

	/** Lists what went wrong with the table's formulas, worded for the chips above it, each with its column's name. */
	readonly formulaProblems = $derived.by(
		(): { text: string; name: string }[] => {
			const cm = this.#host.columns;
			const worded = (p: FormulaProblem) => ({
				name: p.name,
				text: problemText(p, cm.labelOf(columnKey(p.name)))
			});
			// In a comparison, what failed only on the first file's rows: the files may differ in shape.
			const before = (cm.computedBefore?.problems ?? [])
				.map(worded)
				.map((p) => ({
					...p,
					text: p.text && t('formula.inFirstFile', { problem: p.text })
				}));
			return [...(cm.computed?.problems ?? []).map(worded), ...before].filter(
				(p) => p.text
			);
		}
	);

	/** Holds the rows matching the search, the filters and the differences toggle. */
	readonly filtered = $derived.by(() =>
		applyFilters(
			this.differencesOnly && this.diffs
				? this.searched.rows.filter(this.differs)
				: this.searched.rows,
			this.filters.active,
			this.#host.settings.format.timeZone
		)
	);

	/** Tells whether the column's matching rows mix currencies, so their sum adds unlike amounts. */
	mixedMoney = (c: ColumnKey) =>
		this.#host.columns.mixedMoney(c, this.filtered);

	/** Holds a diff's matching rows from each side, for totals that compare. */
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

	/** Computes footer totals over every matching row, not just the visible page; a diff's over the rows after. */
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
			if (v === undefined) {
				// A percentile over too few values says how many it needs.
				const needed = valuesNeeded(fn);
				const count = (sides?.after ?? filtered).filter(
					(r) => amountOf(r.cells[c]) !== undefined
				).length;
				return {
					fn,
					text: '—',
					...(needed !== undefined
						&& count < needed && { needs: { needed, count } })
				};
			}
			const old = sides && aggregate(sides.before, c, fn);
			const { text, mixed } = totalText(
				c,
				fn,
				v,
				sides?.after ?? filtered,
				shared,
				format,
				cm.columnOptions.get(c)
			);
			if (fn === 'count' || fn === 'distinct')
				return {
					fn,
					text,
					delta: cm.signed('count', old, v)
				};
			const delta =
				mixed || cm.kindOf(c) === 'date'
					? undefined
					: cm.signed(c, old, v, shared);
			const leftOut = leftOutOf(sides?.after ?? filtered, c, fn);
			return {
				fn,
				text,
				...(mixed && { perCurrency: true }),
				...(leftOut && { leftOut }),
				delta
			};
		});
	});

	/** Holds the subtotals worked out for group lines so far: anew whenever the tree or the totals change. */
	readonly #subtotals = $derived.by(() => {
		void this.tree;
		void this.totals;
		return new WeakMap<TreeGroup, (Total | undefined)[]>();
	});

	/**
	 * Totals the rows under `g` column by column, as the footer totals the table's: a group line's
	 * subtotals. Worked out when a line shows, once. None where the table totals nothing, nor in a
	 * comparison, whose groups count what differs.
	 */
	groupTotals = (g: TreeGroup): (Total | undefined)[] | undefined => {
		if (!this.totals || this.#host.pivot()) return undefined;
		const cache = this.#subtotals;
		const known = cache.get(g);
		if (known) return known;
		const rows = leavesOf(g);
		const cm = this.#host.columns;
		const shared = commonFields(rows);
		const out = cm.columns.map((c): Total | undefined => {
			const fn = cm.aggregateOf(c);
			const v = fn && aggregate(rows, c, fn);
			if (!fn || v === undefined) return undefined;
			const { text, mixed } = totalText(
				c,
				fn,
				v,
				rows,
				shared,
				this.#host.settings.format,
				cm.columnOptions.get(c)
			);
			return {
				fn,
				text,
				...(mixed && { perCurrency: true })
			};
		});
		cache.set(g, out);
		return out;
	};

	// The component outlives its data (switching examples reuses it), so state naming a column
	// the current data doesn't have is ignored rather than shown as an empty sort or detail row.
	// `null`: the reader cleared the sort the options set.
	readonly activeSort = $derived.by(() => {
		const fieldOptions = this.#host.fieldOptions();
		const fromOptions = fieldOptions?.sort && {
			column: fieldOptions.sort.by,
			dir: fieldOptions.sort.dir
		};
		const on = this.sort === undefined ? fromOptions : this.sort;
		return on && this.#host.columns.columns.includes(on.column)
			? on
			: undefined;
	});

	/** Finds the column whose filter shows only duplicates, if any. */
	readonly #dupColumn = $derived.by(
		() => [...this.filters.active].find(([, f]) => f.kind === 'duplicates')?.[0]
	);

	/** Lists the columns the rows are sorted by, the leading one first, then those ordering its ties. */
	readonly sortKeys = $derived.by(() => {
		const on = this.activeSort;
		if (!on) return [];
		const columns = this.#host.columns.columns;
		return [
			on,
			...this.thenBy.filter(
				(k) => k.column !== on.column && columns.includes(k.column)
			)
		];
	});

	readonly sorted = $derived.by(() => {
		const keys = this.sortKeys;
		// The sort is stable: sorting by the last column first leaves each earlier one's ties in its order.
		if (keys.length)
			return keys.reduceRight(
				(rows, { column, dir }) =>
					sortRows(
						rows,
						column,
						dir,
						this.mixedMoney(column) ? (r) => currencyOf(r.cells) : undefined,
						this.#host.settings.format.locale,
						this.#host.columns.columnOptions.get(column)?.title
					),
				this.filtered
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

	/** Finds the column that names each row in the tree, while the rows show as one. */
	readonly treeColumn = $derived.by(() => {
		const tree = this.#host.tree();
		return tree
			&& this.treeMode
			&& this.#host.columns.columns.includes(tree.column)
			? tree.column
			: undefined;
	});

	readonly treeOn = $derived(this.treeColumn !== undefined);

	readonly tree = $derived.by(() => {
		const tree = this.#host.tree();
		if (!this.treeOn || !tree) return undefined;
		const nodes = buildTree(
			this.sorted,
			tree.segments,
			this.differs,
			tree.isBranch
		);
		// Sorted by a column the table totals, groups rank by their totals among their siblings, as
		// a folder's size ranks it beside its files; otherwise by their first row, as they come.
		const on = this.activeSort;
		const fn = on && this.#host.columns.aggregateOf(on.column);
		return on && fn && !this.#host.pivot()
			? sortByTotals(nodes, on.column, fn, on.dir === 'asc' ? 1 : -1)
			: nodes;
	});

	/**
	 * Groups with something to look at start open: all of them when the result is small or
	 * searched, else the top level. Groups where nothing differs start closed, unless the host asks
	 * for the tree open (a folder's listing) and it is small.
	 */
	#openByDefault = (g: TreeGroup) =>
		!!this.#searchedFor
		|| (g.flagged > 0 && (this.sorted.length <= 200 || g.depth === 0))
		|| (!!this.#host.treeOpen?.() && this.sorted.length <= 200);

	isOpen = (g: TreeGroup) => this.#openByDefault(g) !== this.toggled.has(g.id);
	toggleGroup = (g: TreeGroup) => toggleIn(this.toggled, g.id);
	/** Opens or closes `g` and the groups below it, opening at most EXPAND_LEVELS levels. */
	setOpenBelow = (g: TreeGroup, open: boolean) => this.#setOpen([g], open);
	/** Opens or closes the tree's groups: what the toolbar's Expand all and Collapse all do. Opens at most EXPAND_LEVELS levels. */
	setOpenAll = (open: boolean) => this.#setOpen(this.tree ?? [], open);
	/** Opens every closed group on the way to the row keyed `key`, so its line shows: a match found below them. */
	openTo(key: unknown) {
		const way = (nodes: readonly TreeNode[]): TreeGroup[] | undefined => {
			for (const n of nodes) {
				if (n.kind === 'leaf') {
					if (n.row.key === key) return [];
					continue;
				}
				const below = way(n.children);
				if (below) return [n, ...below];
			}
			return undefined;
		};
		for (const g of way(this.tree ?? []) ?? [])
			if (!this.isOpen(g)) this.toggleGroup(g);
	}
	#setOpen(nodes: readonly TreeNode[], open: boolean) {
		const visit = (n: TreeNode, level: number) => {
			if (n.kind !== 'group' || (open && level >= EXPAND_LEVELS)) return;
			if (this.#openByDefault(n) === open) this.toggled.delete(n.id);
			else this.toggled.add(n.id);
			for (const c of n.children) visit(c, level + 1);
		};
		for (const n of nodes) visit(n, 0);
	}

	/** Holds what gets paged: tree lines, or plain rows. */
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

	/** Says the table has no pages (`pager: none`): every line in one, the table drawing those on screen. */
	readonly unpaged = $derived.by(
		() => this.#host.fieldOptions()?.pager === 'none'
	);

	get pageCount() {
		return this.unpaged ? 1 : this.#paged.count;
	}

	get current() {
		return this.unpaged ? 0 : this.#paged.current;
	}

	readonly visible = $derived.by(() =>
		this.unpaged ? this.lines : this.#paged.slice(this.lines)
	);

	readonly rangeText = $derived.by(() => {
		const fmt = this.#host.count;
		if (this.pageCount > 1) return this.#paged.rangeText;
		// The data's size, not what's open: opening a section doesn't change it.
		const rows = { count: this.sorted.length, n: fmt(this.sorted.length) };
		return this.groupCount
			? t('table.itemsInGroups', {
					...rows,
					groupCount: this.groupCount,
					groups: fmt(this.groupCount)
				})
			: t('count.items', rows);
	});
}
