import { stringify } from '@arbitrary-ui/core/infer/json';
import { keepWritten } from '@arbitrary-ui/core/infer/values/written-digits';
import { untrack } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { ColumnFilter } from '@arbitrary-ui/core/infer/filters';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { measureParts } from '@arbitrary-ui/core/infer/aui-options';
import {
	columnKey,
	isComparedColumn,
	type RowKey,
	type ColumnKey,
	type PivotKind,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	aggregate,
	rangeReader,
	amountReader,
	readsOver,
	compareValues,
	GROUP_ROWS,
	leftOutOf,
	commonFields,
	sortRows,
	valuesNeeded,
	type Aggregate,
	type SortDir,
	type ColumnReads
} from '@arbitrary-ui/core/infer/table';
import {
	buildTree,
	visibleNodes,
	type IsBranch,
	type TreeGroup,
	type TreeNode
} from '@arbitrary-ui/core/infer/shapes/tree';
import { cellsUnread } from '@arbitrary-ui/core/infer/asked-figures';
import { shownTimes } from '@arbitrary-ui/core/infer/values/shown-time';
import { currencyOf } from '@arbitrary-ui/core/infer/values/money';
import type { ColumnModel } from './column-model.svelte';
import { sameWhileEqual } from '../../document/view-choices.svelte';
import { flaggedCount, pivotDiffs, type Comparison } from './comparison';
import type { RenderSettings } from '../context';
import { ColumnFilters } from './filters.svelte';
import { TableSearch } from './table-search.svelte';
import { filtersFromOptions, totalText, mixesUnits } from './table-figures';
import { Paged } from './paged.svelte';
import { choiceUnless } from '../../document/view-choices.svelte';
import {
	sourceOf,
	wrongPlaceholders,
	wrongPlaceholdersText
} from '@arbitrary-ui/core/infer/placeholders';
import { EXPAND_LEVELS } from '../expand-levels';
import { toggleIn, type Total } from './table-view';
import { problemText } from '@arbitrary-ui/core/infer/formula/words';
import type { FormulaProblem } from '@arbitrary-ui/core/infer/formula/table';

/** Names a column the rows are sorted by, and which way. */
export interface SortKey {
	column: ColumnKey;
	dir: SortDir;
}

export interface TreeSource {
	column: ColumnKey;
	segments: (r: Row) => string[];
	/** Tells whether a row stands for a group with nothing in it (an empty folder) rather than a line. */
	isBranch?: IsBranch;
}

/** Sets how long typing in the search box pauses before the rows are searched. */
const SEARCH_PAUSE_MS = 150;

/** Lists the items under a grouped table's rows (each group's members); none where the rows are items. */
function itemsUnder(rows: Row[]): Row[] | undefined {
	if (!rows.length || !rows.every((r) => Array.isArray(r.cells[GROUP_ROWS])))
		return undefined;
	return rows.flatMap((r) =>
		(r.cells[GROUP_ROWS] as Record<string, unknown>[]).map((cells, i): Row => ({
			key: `${r.key}/${i}`,
			cells
		}))
	);
}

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
	sign: 1 | -1,
	reads: ColumnReads
): TreeNode[] {
	/** Gives a row's amount as its cell shows it, to rank beside a group's figure. */
	const amount = (v: unknown) =>
		typeof v === 'string' ? (reads.amounts?.read(v) ?? v) : v;
	const valued = nodes.map((n) => ({
		n:
			n.kind === 'group'
				? { ...n, children: sortByTotals(n.children, column, fn, sign, reads) }
				: n,
		v:
			n.kind === 'leaf'
				? n.row.cells[column]
				: aggregate(leavesOf(n), column, fn, reads)
	}));
	const empty = (v: unknown) => v === undefined || v === null || v === '';
	return valued
		.sort((a, b) =>
			empty(a.v) || empty(b.v)
				? Number(empty(a.v)) - Number(empty(b.v))
				: sign * compareValues(amount(a.v), amount(b.v))
		)
		.map((x) => x.n);
}

/** Picks the options a column's order goes by. */
const sortedBy = (o: FieldOptions | undefined) => ({
	title: o?.title,
	format: o?.format,
	sourceUnit: o?.sourceUnit,
	sourceClock: o?.sourceClock
});

/** Describes what a table hands its rows: its columns, its options, and what a comparison or diff adds. */
export interface RowViewHost {
	columns: ColumnModel;
	fieldOptions: () => FieldOptions | undefined;
	pivot: () => PivotKind | false;
	/**
	 * Describes rows as a tree: the column that names each row in it, and each row's path segments. A
	 * pivot's keys, or the column a `tree` option names.
	 */
	tree: () => TreeSource | undefined;
	/**
	 * Gives what a diff or pivot says of the rows: a pivot's rules and expected changes decide its
	 * differences, a diff's sides its totals.
	 */
	comparison: () => Comparison | undefined;
	settings: RenderSettings;
	/** Tells whether the host asks this table's tree to start open (RenderSettings.treeOpen). */
	treeOpen?: () => boolean;
	/** Gives what reads the cells of a grouped table's items: its own rows hold their figures. */
	itemReads?: () => ((c: ColumnKey) => ColumnReads) | undefined;
	/** Writes a count in the reader's language. */
	count: (n: number) => string;
	/** Gives the totals rows the file writes after this table, a CSV's (RenderSettings.tables); none, undefined. */
	stated?: () => Record<string, unknown>[] | undefined;
}

/**
 * Holds one cell of a totals row as the file writes it, shown as its column shows values; and, in a
 * column the page sums too, the page's sum where the two differ.
 */
export interface StatedTotal {
	text: string;
	/** Holds the page's sum of every row, shown, where the file's figure isn't it. */
	differs?: string;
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
	/** Sorts by `keys` in turn, or with none by nothing: the reader's choice of the `sort` option. */
	#chooseSort(keys: SortKey[]) {
		this.#host.columns.setTableOption(
			'sort',
			keys.length ? keys.map((k) => ({ by: k.column, dir: k.dir })) : null
		);
	}
	readonly #paged: Paged;
	get pageSize() {
		return this.#paged.size;
	}

	set pageSize(size: number) {
		this.#paged.size = size;
	}

	/** Holds a page size for as long as something lasts (see Paged.lasting). */
	get lasting() {
		return this.#paged.lasting;
	}

	set lasting(size: number | undefined) {
		this.#paged.lasting = size;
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
			format: host.count,
			choose: (size) =>
				cm.setTableOption(
					'pageSize',
					choiceUnless(
						size === this.defaultPageSize(),
						size,
						cm.fileOption('pageSize')
					)
				)
		});
		this.filters = new ColumnFilters({
			available: () => cm.available,
			rows: () => cm.rows,
			kindOf: (c) => cm.kindOf(c),
			offersOf: cm.offersOf,
			limitsBy: cm.limitsBy,
			optionsOf: (c) => cm.columnOptions.get(c),
			readsOf: cm.readsOf,
			format: () => host.settings.format,
			shown: (c, v, cells) => cm.formatted(c, v, cells).text,
			fromOptions: () => this.#filtersFromOptions,
			// Other rows show from here on: from the first of them.
			choose: (c, filter) => {
				cm.setColumnOption(c, 'filter', filter);
				this.page = 0;
			},
			putBack: (c) => {
				cm.putBackColumnOption(c, 'filter');
				this.page = 0;
			}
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

	/**
	 * Sorts by `column` alone, or by nothing; a column already in the sort keeps its place and takes
	 * `dir`.
	 */
	setSort(column: ColumnKey | undefined, dir: SortDir = 'asc') {
		const keys = this.sortKeys;
		const at = keys.findIndex((k) => k.column === column);
		if (column && at >= 0)
			this.#chooseSort(keys.map((k, i) => (i === at ? { column, dir } : k)));
		else this.#chooseSort(column ? [{ column, dir }] : []);
		this.page = 0;
	}

	/**
	 * Sorts by `column` alone, ascending, then descending, then no longer: a click on its heading. The
	 * sort the file sets comes back then, unless `column` is in it: that one is taken off.
	 */
	toggleSort(column: ColumnKey) {
		const on = this.activeSort;
		const file = this.#host.columns.fileOption('sort');
		if (on?.column !== column) this.#chooseSort([{ column, dir: 'asc' }]);
		else if (on.dir === 'asc') this.#chooseSort([{ column, dir: 'desc' }]);
		else if (file?.length && !file.some((k) => k.by === column))
			this.#host.columns.setTableOption('sort', undefined);
		else this.#chooseSort([]);
		this.page = 0;
	}

	/**
	 * Adds `column` to the sort, to order the rows it leaves tied: Shift+click on a heading. Again turns
	 * it descending, a third time takes it out; the next column then leads.
	 */
	addSort(column: ColumnKey) {
		const keys = this.sortKeys;
		if (!keys.length) return this.toggleSort(column);
		const at = keys.findIndex((k) => k.column === column);
		let next: SortKey[];
		if (at < 0) next = [...keys, { column, dir: 'asc' }];
		else if (keys[at].dir === 'asc')
			next = keys.map((k, i) => (i === at ? { column, dir: 'desc' } : k));
		else next = keys.filter((_, i) => i !== at);
		this.#chooseSort(next);
		this.page = 0;
	}

	/** Gives a row's key as its steps. Untracked: made anew with every choice, while the keys change only with the rows. */
	readonly #stepsOf = (key: RowKey): readonly string[] =>
		untrack(() => this.#host.tree())?.segments({ key, cells: {} }) ?? [
			String(key)
		];
	/**
	 * Pivot only: finds, per row, the cells worth a look. A `differs` pivot flags values that disagree
	 * with the majority; a `missing` pivot (translations) flags the languages lacking the text.
	 */
	readonly diffs = $derived.by(() => {
		const pivot = this.#host.pivot();
		const cm = this.#host.columns;
		if (!pivot) return undefined;
		const comparison = this.#host.comparison();
		const diffs = pivotDiffs(
			cm.rows,
			cm.columns.filter(isComparedColumn),
			pivot,
			comparison,
			this.#stepsOf
		);
		if (!comparison) return diffs;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a derived value, built whole and never changed in place
		return new Map(
			[...diffs].map(([key, cells]) => [
				key,
				// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a derived value, built whole and never changed in place
				new Set(
					[...cells].filter((c) => !comparison.expected(key, columnKey(c)))
				)
			])
		);
	});

	/** Tells whether the comparison's rules leave the row out: shown, never a difference. */
	notCompared = (r: Row) =>
		!(this.#host.comparison()?.isCompared(r.key) ?? true);

	readonly diffCount = $derived(this.diffs ? flaggedCount(this.diffs) : 0);
	differs = (r: Row) => (this.diffs?.get(r.key)?.size ?? 0) > 0;
	/** Holds the languages a comparison of translations shows, the same list while it says the same. */
	readonly #languages = $derived.by(
		sameWhileEqual(() =>
			this.#host.pivot() === 'missing'
				? this.#host.columns.columns.filter(isComparedColumn)
				: []
		)
	);
	/** Names the language the others' placeholders are held to; undefined but for translations. */
	readonly sourceLanguage = $derived.by(() =>
		this.#host.pivot() === 'missing'
			? sourceOf(
					this.#host.columns.rows,
					this.#host.columns.available.filter(isComparedColumn),
					this.#host.fieldOptions()?.sourceLanguage
				)
			: undefined
	);
	/** Holds the translations whose placeholders differ from the source language's, by row and column. */
	readonly #wrong = $derived.by(() => {
		const source = this.sourceLanguage;
		if (source === undefined) return undefined;
		return wrongPlaceholders(
			this.#host.columns.rows,
			[source, ...this.#languages.filter((c) => c !== source)],
			source,
			this.#stepsOf
		);
	});
	/** Says what is wrong with a translation's placeholders, a line per problem. */
	wrongTitle = (r: Row, c: ColumnKey) => {
		const w = this.#wrong?.get(r.key)?.get(c);
		return (
			w
			&& wrongPlaceholdersText(
				w,
				this.#host.columns.labelOf(this.sourceLanguage!)
			)
		);
	};
	isWrong = (r: Row) => !!this.#wrong?.has(r.key);
	readonly wrongCount = $derived(this.#wrong?.size ?? 0);
	readonly wrongToggleLabel = $derived.by(() =>
		t('table.wrongPlaceholdersOnly', { n: this.#host.count(this.wrongCount) })
	);
	/** Shows only the items with wrong placeholders; with differencesOnly on too, the items of either. */
	wrongOnly = $state(false);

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
				(c) => cm.kindOf(c),
				this.#host.settings.format.locale
			);
		});

	readonly searched = $derived.by(() =>
		this.#search.results(
			this.#host.columns.rows,
			this.#host.columns.itemColumns,
			this.#searchedFor,
			this.#host.settings.format,
			// What the table shows with its options: a renamed value is found by its name.
			this.#host.columns.columnOptions,
			this.#host.columns.nestedOptions
		)
	);

	/** Looks for the same words, among the rows found, in the columns the app hides by itself. */
	readonly #hiddenSearch = new TableSearch();

	/** Counts the matches in columns the app hides by itself, which nothing on the page would show; 0 while searching. */
	readonly hiddenMatches = $derived.by(() => {
		const cm = this.#host.columns;
		const hidden = cm.available.filter(cm.hiddenByApp);
		const { rows, progress } = this.searched;
		if (!hidden.length || progress !== undefined || !this.#searchedFor.trim())
			return 0;
		return this.#hiddenSearch.results(
			rows,
			hidden,
			this.#searchedFor,
			this.#host.settings.format,
			cm.columnOptions,
			cm.nestedOptions
		).rows.length;
	});

	/** Stops the search still going through the rows; what it found so far stays. */
	stopSearch() {
		this.#search.halt();
	}

	/** Lets the search's worker go, with the table that drew these rows. */
	dispose() {
		this.#search.stop();
		this.#hiddenSearch.stop();
	}

	/**
	 * Lists what went wrong with the table's formulas, worded, each with its column's name: the one being written
	 * too. First the options that name a column the table doesn't have.
	 */
	readonly allFormulaProblems = $derived.by(
		(): {
			text: string;
			name: string;
			offers?: 'clash' | 'check' | 'link' | 'option';
		}[] => {
			const cm = this.#host.columns;
			const worded = (p: FormulaProblem) => {
				const label = cm.labelOf(columnKey(p.name));
				return {
					name: p.name,
					text: problemText(
						p,
						p.link ? t('formula.linkOf', { column: label }) : label
					),
					...(p.error?.code === 'column_exists' && {
						offers: 'clash' as const
					}),
					...(p.link && { offers: 'link' as const })
				};
			};
			// A check that ran says how many items hold something else than its formula gives.
			const differing = [...(cm.checked?.checks ?? [])].flatMap(([name, c]) =>
				c.differ.size
					? [
							{
								name,
								offers: 'check' as const,
								text: t(
									c.condition ? 'formula.checkFails' : 'formula.checkDiffers',
									{
										what: cm.labelOf(columnKey(name)),
										n: String(c.differ.size),
										count: c.differ.size
									}
								)
							}
						]
					: []
			);
			// In a comparison, what failed only on the first file's rows: the files may differ in shape.
			const before = (cm.computedBefore?.problems ?? [])
				.map(worded)
				.map((p) => ({
					...p,
					text: p.text && t('formula.inFirstFile', { problem: p.text })
				}));
			const options = cm.unknownColumns.map(({ option, name, suggestion }) => ({
				name,
				offers: 'option' as const,
				text:
					suggestion === undefined
						? t('table.optionNoColumn', { option, name })
						: t('table.optionNoColumnHint', { option, name, suggestion })
			}));
			return [
				...options,
				...this.unanswered,
				...cm.formulaProblems.map(worded),
				...before,
				...differing
			].filter((p) => p.text);
		}
	);

	/**
	 * Says why a total, a range filter or a chart asked of a column gives nothing for cells that begin with a number: how
	 * many aren't read as one, or as a date, and one of them. A total that counts some says so beside itself.
	 */
	readonly unanswered = $derived.by(() => {
		const cm = this.#host.columns;
		const rows = itemsUnder(cm.rows) ?? cm.rows;
		const { measure, groupBy } = this.#host.fieldOptions() ?? {};
		const charted = groupBy && measure && measureParts(measure).column;
		return cm.available.flatMap((c) => {
			const options = cm.columnOptions.get(c);
			const f = this.filters.active.get(c);
			const dated = f?.kind === 'dates' && !!(f.from ?? f.to);
			const fn = cm.aggregateOf(c) ?? (c === charted ? 'sum' : undefined);
			let asked: 'filter' | 'chart' | 'total' | undefined;
			if (f?.kind === 'range' && (f.min ?? f.max) !== undefined)
				asked = 'filter';
			else if (fn && aggregate(rows, c, fn, cm.readsOf(c)) === undefined)
				asked = c === charted ? 'chart' : 'total';
			// What a file's reading leaves undecided, its own warning says.
			if (cm.baseOptions.get(c)?.unread) asked = undefined;
			const read = dated
				? shownTimes(c, this.#host.settings.format, options)
				: rangeReader(cm.readsOf(c));
			const unread = asked || dated ? cellsUnread(rows, c, read) : [];
			const [example] = unread;
			const count = unread.length;
			const said = {
				column: cm.labelOf(c),
				count,
				n: this.#host.count(count),
				example
			};
			let text = '';
			if (dated && count) text = t('table.cellsNoDates', said);
			else if (asked && count)
				text = t('table.cellsNoNumbers', { ...said, asked });
			return text ? [{ name: c, offers: 'option' as const, text }] : [];
		});
	});

	/**
	 * Lists what went wrong with the table's formulas for the chips above it: not the one being written,
	 * which says what's wrong in its own field.
	 */
	readonly formulaProblems = $derived.by(() => {
		const draft = this.#host.columns.formulaDraft?.name;
		return this.allFormulaProblems.filter((p) => p.name !== draft);
	});

	/** Holds a row that shows though it doesn't match, with what the rows were narrowed by when it was asked for. */
	#keeps = $state.raw<{ row: Row['key']; under: string }>();
	#narrowedBy = () =>
		stringify([
			this.query,
			this.wrongOnly,
			[...this.filters.active].map(([c, f]) => [
				c,
				Object.values(f).map((v) => (v instanceof Set ? [...v] : v))
			])
		]);

	/** Has `row` show though the search or a filter leaves it out, until the reader narrows the rows anew. */
	keepShown(row: Row['key']) {
		this.#keeps = { row, under: this.#narrowedBy() };
	}

	/** Holds the rows matching the search, the filters and the differences toggle, and one kept with them (keepShown). */
	readonly filtered = $derived.by(() => {
		const rows = this.#matching;
		const keeps = this.#keeps;
		if (!keeps || rows.some((r) => r.key === keeps.row)) return rows;
		const row = this.#host.columns.rows.find((r) => r.key === keeps.row);
		return row && keeps.under === this.#narrowedBy() ? [...rows, row] : rows;
	});

	readonly #matching = $derived.by(() =>
		this.filters.keep(
			(this.differencesOnly && this.diffs) || this.wrongOnly
				? this.searched.rows.filter(
						(r) =>
							(this.differencesOnly && this.differs(r))
							|| (this.wrongOnly && this.isWrong(r))
					)
				: this.searched.rows,
			this.filters.active
		)
	);

	/** Tells whether the column's matching rows mix currencies, so their sum adds unlike amounts. */
	mixedMoney = (c: ColumnKey) =>
		this.#host.columns.mixedMoney(c, this.filtered);

	/** Tells whether the filtered rows state units beside column `c`'s numbers that don't convert into one. */
	mixedUnits = (c: ColumnKey) =>
		mixesUnits(c, this.filtered, this.#host.columns.readsOf(c));

	/** Tells whether column `c`'s numbers can't share one scale: in several currencies, or units. */
	mixes = (c: ColumnKey) => this.mixedMoney(c) || this.mixedUnits(c);

	/** Holds a diff's matching rows from each side, for totals that compare. */
	readonly #sides = $derived.by(() => {
		const comparison = this.#host.comparison();
		if (comparison?.kind !== 'diff') return undefined;
		return {
			after: this.filtered.filter((r) => comparison.onlyIn(r.key) !== 'before'),
			before: this.filtered
				.filter((r) => comparison.onlyIn(r.key) !== 'after')
				.map((r) => {
					const was = comparison.before(r.key);
					if (!was) return r;
					const cells = { ...r.cells, ...was };
					keepWritten(r.cells, cells);
					keepWritten(was, cells);
					return { ...r, cells };
				})
		};
	});

	/** Computes footer totals over every matching row, not just the visible page; a diff's over the rows after. */
	readonly totals = $derived.by((): (Total | undefined)[] | undefined => {
		const cm = this.#host.columns;
		const format = this.#host.settings.format;
		const filtered = this.filtered;
		const sides = this.#sides;
		if (!cm.columns.some((c) => cm.aggregateOf(c))) return undefined;
		// A grouped table's figure is worked out from the items under its groups, not from the groups'
		// own figures: a median of medians isn't the median, and sums in several currencies don't add.
		const items = itemsUnder(sides?.after ?? filtered);
		const itemsShared = items && commonFields(items);
		const shownShared = commonFields(filtered);
		return cm.columns.map((c) => {
			const fn = cm.aggregateOf(c);
			if (!fn) return undefined;
			const fromItems = items?.some((r) => c in r.cells);
			const over = fromItems ? items! : (sides?.after ?? filtered);
			const shared = fromItems ? itemsShared! : shownShared;
			const readsOf =
				(fromItems ? this.#host.itemReads?.() : undefined) ?? cm.readsOf;
			const reads = readsOver(readsOf(c), over);
			const v = aggregate(over, c, fn, reads);
			if (v === undefined) {
				// A percentile over too few values says how many it needs.
				const needed = valuesNeeded(fn);
				const count = over.filter(
					(r) => amountReader(reads)(r.cells[c]) !== undefined
				).length;
				const none = leftOutOf(over, c, fn, reads);
				return {
					fn,
					text: '—',
					...(none && { leftOut: none }),
					...(needed !== undefined
						&& count < needed && { needs: { needed, count } })
				};
			}
			const old = sides && aggregate(sides.before, c, fn, reads);
			const { text, mixed, per } = totalText(
				c,
				fn,
				v,
				over,
				reads,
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
			// Two sums of unlike kinds have no difference.
			const unlike =
				sides
				&& reads.amounts?.kind !== readsOver(reads, sides.before).amounts?.kind;
			const delta =
				mixed || reads.units || reads.dates || unlike
					? undefined
					: cm.signed(c, old, v, shared, over);
			const leftOut = leftOutOf(over, c, fn, reads);
			return {
				fn,
				text,
				...(per && { per }),
				...(leftOut && { leftOut }),
				delta
			};
		});
	});

	/**
	 * Holds the totals rows the file writes after the table, a line each under the footer, each cell as
	 * its column shows values. Where the page sums a column too (`aggregate: "sum"`), a figure that isn't
	 * the sum of every row says so: a row read wrong, or one missing. Columns the page doesn't sum are
	 * left alone, as a file's total of a rate is often its average.
	 */
	readonly stated = $derived.by(
		(): (StatedTotal | undefined)[][] | undefined => {
			const lines = this.#host.stated?.();
			if (!lines?.length) return undefined;
			const cm = this.#host.columns;
			const format = this.#host.settings.format;
			const all = cm.rows;
			const shared = commonFields(all);
			return lines.map((line) =>
				cm.columns.map((c) => {
					const v = line[c];
					if (v === undefined || v === null || v === '') return undefined;
					const options = cm.columnOptions.get(c);
					const { units, ...reads } = cm.readsOf(c);
					const shown = (n: unknown) =>
						totalText(c, 'sum', n, all, reads, shared, format, options).text;
					if (typeof v !== 'number') return { text: shown(v) };
					const sum =
						cm.aggregateOf(c) === 'sum' && !units
							? aggregate(all, c, 'sum', reads)
							: undefined;
					const differs =
						typeof sum === 'number'
						&& Math.abs(sum - v) > Math.max(0.005, 1e-9 * Math.abs(v));
					return { text: shown(v), ...(differs && { differs: shown(sum) }) };
				})
			);
		}
	);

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
			if (!fn) return undefined;
			const reads = cm.readsOf(c);
			const v = aggregate(rows, c, fn, reads);
			const leftOut = leftOutOf(rows, c, fn, reads);
			if (v === undefined) return leftOut && { fn, text: '—', leftOut };
			const { text, per } = totalText(
				c,
				fn,
				v,
				rows,
				reads,
				shared,
				this.#host.settings.format,
				cm.columnOptions.get(c)
			);
			return {
				fn,
				text,
				...(per && { per }),
				...(leftOut && { leftOut })
			};
		});
		cache.set(g, out);
		return out;
	};

	/**
	 * Lists the columns the rows are sorted by, the leading one first, then those ordering its ties.
	 * A column the data doesn't have (options written for other data) is left out rather than shown
	 * as an empty sort; one `columns` leaves out or `hidden` hides still sorts. A column named twice
	 * counts where it comes first.
	 */
	readonly sortKeys = $derived.by((): SortKey[] => {
		const columns = this.#host.columns.allColumns;
		const sort = this.#host.fieldOptions()?.sort ?? [];
		return sort
			.filter(
				({ by }, i) =>
					columns.includes(by) && sort.findIndex((k) => k.by === by) === i
			)
			.map(({ by, dir }) => ({ column: by, dir }));
	});

	/** Finds the column that sorts the rows first, if any. */
	readonly activeSort = $derived(this.sortKeys[0] as SortKey | undefined);

	/** Finds the column whose filter shows only duplicates, if any. */
	readonly #dupColumn = $derived.by(
		() => [...this.filters.active].find(([, f]) => f.kind === 'duplicates')?.[0]
	);

	/**
	 * Holds what the sort needs to know of each sort key, the same value while it says the same: a
	 * choice elsewhere (grouping) makes the options anew, and the rows shouldn't be sorted again for it.
	 */
	readonly #sortPlan = $derived.by(
		sameWhileEqual(() =>
			this.sortKeys.map(({ column, dir }) => ({
				column,
				dir,
				mixed: this.mixedMoney(column),
				...sortedBy(this.#host.columns.columnOptions.get(column))
			}))
		)
	);

	readonly sorted = $derived.by(() => {
		const keys = this.#sortPlan;
		// Untracked: the plan holds the options they come from, and the rows are what is sorted.
		const reads = (c: ColumnKey) =>
			untrack(() => this.#host.columns.readsOf(c));
		// The sort is stable: sorting by the last column first leaves each earlier one's ties in its order.
		if (keys.length)
			return keys.reduceRight(
				(rows, { column, dir, mixed, title }) =>
					sortRows(
						rows,
						column,
						dir,
						reads(column),
						mixed ? (r) => currencyOf(r.cells) : undefined,
						this.#host.settings.format.locale,
						title
					),
				this.filtered
			);
		// Duplicates found: sorted by that column, so each value's rows sit together.
		if (this.#dupColumn)
			return sortRows(
				this.filtered,
				this.#dupColumn,
				'asc',
				reads(this.#dupColumn),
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
			tree.isBranch,
			this.isWrong
		);
		// Sorted by a column the table totals, groups rank by their totals among their siblings, as
		// a folder's size ranks it beside its files; otherwise by their first row, as they come.
		const on = this.activeSort;
		const cm = this.#host.columns;
		const fn = on && cm.aggregateOf(on.column);
		return on && fn && !this.#host.pivot()
			? sortByTotals(
					nodes,
					on.column,
					fn,
					on.dir === 'asc' ? 1 : -1,
					cm.readsOf(on.column)
				)
			: nodes;
	});

	/**
	 * Groups with something to look at start open: all of them when the result is small or
	 * searched, else the top level. Groups where nothing differs start closed, unless the host asks
	 * for the tree open (a folder's listing) and it is small.
	 */
	#openByDefault = (g: TreeGroup) =>
		!!this.#searchedFor
		|| (g.flagged + g.wrong > 0 && (this.sorted.length <= 200 || g.depth === 0))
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

	/**
	 * Says the table has no pages (`pager: none`): every line in one, the table drawing those on screen.
	 * Cards page anyway, as tiles do: side by side and of any height, their place can't be worked out.
	 */
	readonly unpaged = $derived.by(
		() =>
			!this.#host.columns.cards
			&& (this.#host.fieldOptions()?.pager
				?? this.#host.settings.paging?.controls) === 'none'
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
