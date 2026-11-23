import { untrack } from 'svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { SPLIT_SAMPLE, splitCandidates } from '@arbitrary-ui/core/infer/bars';
import {
	edgeTable,
	idsIn,
	pairedColumns
} from '@arbitrary-ui/core/infer/graph';
import { amountOf } from '@arbitrary-ui/core/infer/guards';
import type { Hint } from '@arbitrary-ui/core/infer/hints';
import { inSentence, type Label } from '@arbitrary-ui/core/infer/keys';
import {
	summarize,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	commonFields,
	histogram,
	type ColumnKind,
	sampleOf
} from '@arbitrary-ui/core/infer/table';
import {
	formatValue,
	type FormatOptions,
	formatDerived
} from '@arbitrary-ui/core/infer/values';
import { scatterPoints } from './scatter-points';

/** Describes what a table hands its charts: its rows and columns, and how it names and shows them. */
export interface ChartsHost {
	hint: () => Hint | undefined;
	/** Gives the rows as the table was given them, before projections and conversions. */
	input: () => Row[];
	rows: () => Row[];
	/** Gives the rows matching the search and filters: what the charts draw. */
	filtered: () => Row[];
	columns: () => ColumnKey[];
	numberColumns: () => ColumnKey[];
	kindOf: (c: ColumnKey) => ColumnKind;
	labelOf: (c: ColumnKey) => Label;
	columnHint: (c: ColumnKey) => Hint | undefined;
	format: () => FormatOptions;
	/** Tells whether the column's amounts are in more than one currency. */
	mixedMoney: (c: ColumnKey) => boolean;
}

/**
 * Runs the jobs in order, in idle moments; the returned function stops the rest. A job is given
 * `stop`, which says when the idle moment is used up, and returns whether it finished: one that
 * didn't goes on in the next. Safari has no requestIdleCallback: a timer and 8 ms stand in.
 */
function whenIdle(jobs: ((stop: () => boolean) => boolean)[]): () => void {
	let stopped = false;
	let i = 0;
	const later = (f: (stop: () => boolean) => void) => {
		if (typeof requestIdleCallback === 'function')
			requestIdleCallback((d) => f(() => d.timeRemaining() < 1));
		else
			setTimeout(() => {
				const end = performance.now() + 8;
				f(() => performance.now() >= end);
			}, 50);
	};
	const next = (stop: () => boolean) => {
		if (stopped || i >= jobs.length) return;
		if (jobs[i](stop)) i++;
		later(next);
	};
	later(next);
	return () => (stopped = true);
}

type Ends = [ColumnKey, ColumnKey];
type Scatter = NonNullable<Hint['scatter']>;

/** Holds the charts a table opens above itself: a histogram, a scatter plot, a graph of its rows. */
export class TableChartState {
	#host: ChartsHost;

	histColumn = $state<ColumnKey>();
	/** Holds the rows as dots, one number column against another; the hint can open it. */
	scatterOf = $state<Scatter>();
	/** Holds the two columns each row joins when the rows show as a graph; a hint can open it. */
	graphEnds = $derived.by((): Ends | undefined => {
		const hint = this.#host.hint();
		return hint?.view === 'graph' && hint.from && hint.to
			? [hint.from, hint.to]
			: undefined;
	});

	constructor(host: ChartsHost) {
		this.#host = host;
		this.scatterOf = untrack(() => host.hint()?.scatter);
		// The hint arrives after the table is made (an example's hints load beside it) and changes as
		// it's edited; re-parsed but the same, it leaves the reader's choice alone.
		const scatterHint = $derived(JSON.stringify(host.hint()?.scatter ?? null));
		$effect(() => {
			const sc = JSON.parse(scatterHint) as Scatter | null;
			untrack(() => (this.scatterOf = sc ?? undefined));
		});
		// The menu asks graphPair on every open; its first ask reads every column (~1 s on 100k rows
		// with the CPU at a phone's speed). Read here instead, as much as each idle moment has room for.
		$effect(() => {
			const rows = host.input();
			const columns = host
				.columns()
				.filter((c) => host.kindOf(c) !== 'measure');
			return whenIdle(
				columns.map((c) => (stop) => idsIn(rows, c, stop) !== undefined)
			);
		});
	}

	/** Holds the rows matching the search and filters, as links between the two columns' values. */
	readonly graph = $derived.by(
		() =>
			this.graphEnds
			&& edgeTable(
				this.#host.filtered(),
				this.graphEnds[0],
				this.graphEnds[1],
				this.#host.hint()?.title
			)
	);

	/** Finds the columns `column` would make a graph with, `from` first; amounts never pair. */
	graphPair(column: ColumnKey) {
		const h = this.#host;
		return h.kindOf(column) === 'measure'
			? undefined
			: (pairedColumns(
					h.input(),
					column,
					h.columns().filter((c) => h.kindOf(c) !== 'measure')
				) as { ends: Ends; tree: boolean } | undefined);
	}

	/** Writes the title: "Graph: Origin → Destination" for links, "Tree: Object ID → Parent ID" for rows pointing at their parent. */
	graphTitle([from, to]: Ends, tree: boolean) {
		return t(tree ? 'table.treeTitle' : 'table.graphTitle', {
			from: this.#host.labelOf(from),
			to: this.#host.labelOf(to)
		});
	}

	/** Builds the column menu's graph line: the graph `column` is in, or the one it would make. */
	graphMenu(column: ColumnKey) {
		const ends = this.graphEnds;
		const shown = !!ends?.includes(column);
		const pair =
			shown && ends
				? { ends, tree: !!this.graph?.tree }
				: this.graphPair(column);
		if (!pair) return undefined;
		return {
			label: this.graphTitle(pair.ends, pair.tree),
			shown,
			toggle: () => (this.graphEnds = shown ? undefined : pair.ends)
		};
	}

	/** Builds the column menu's histogram line. */
	histogramMenu(column: ColumnKey) {
		return {
			shown: this.histColumn === column,
			toggle: () =>
				(this.histColumn = this.histColumn === column ? undefined : column)
		};
	}

	/**
	 * Builds the column menu's scatter line, for a column of amounts in a table with another: against the
	 * next one, wrapping round. An ID or a code is a number nobody plots.
	 */
	scatterMenu(column: ColumnKey) {
		const measures = this.plottable();
		if (!measures.includes(column) || measures.length < 2) return undefined;
		return {
			shown: this.scatterOf?.x === column,
			toggle: () =>
				(this.scatterOf =
					this.scatterOf?.x === column
						? undefined
						: {
								x: column,
								// Columns tend to sit by what they relate to.
								y: measures[(measures.indexOf(column) + 1) % measures.length]
							})
		};
	}

	/** Lists the number columns a scatter offers: amounts, not identifiers. */
	plottable(): ColumnKey[] {
		return this.#host
			.numberColumns()
			.filter((c) => this.#host.kindOf(c) === 'measure');
	}

	/** Counts the distribution of one numeric column over the rows matching the search. */
	readonly hist = $derived.by(() => {
		const h = this.#host;
		const c = this.histColumn;
		if (!c || !h.columns().includes(c)) return undefined;
		const filtered = h.filtered();
		const data = histogram(filtered.flatMap((r) => amountOf(r.cells[c]) ?? []));
		if (!data) return undefined;
		const shared = commonFields(filtered);
		const hint = h.columnHint(c);
		return {
			data,
			title: t(
				h.mixedMoney(c) ? 'table.distributionMixed' : 'table.distribution',
				{ column: inSentence(h.labelOf(c)) }
			),
			format: (n: number) =>
				formatDerived(c, n, sampleOf(filtered, c), shared, h.format(), hint)
					.text
		};
	});

	/** Lists the columns a scatter can colour its dots by: a handful of values each. */
	readonly colourColumns = $derived.by(() => {
		const sc = this.scatterOf;
		return sc
			? splitCandidates(
					// splitCandidates reads only this many: map no more.
					this.#host
						.rows()
						.slice(0, SPLIT_SAMPLE)
						.map((r) => r.cells),
					this.#host.columns().filter((c) => c !== sc.x && c !== sc.y)
				)
			: [];
	});

	readonly scatter = $derived.by(() => {
		const h = this.#host;
		const sc = this.scatterOf;
		const columns = h.columns();
		if (!sc || !columns.includes(sc.x) || !columns.includes(sc.y))
			return undefined;
		const color =
			sc.color && this.colourColumns.includes(sc.color) ? sc.color : undefined;
		const filtered = h.filtered();
		const shared = commonFields(filtered);
		const { points, series } = scatterPoints(filtered, sc.x, sc.y, {
			labelOf: (r) => summarize(r.cells, h.hint()?.title),
			colourOf: color
				? (r) =>
						formatValue(
							color,
							r.cells[color],
							r.cells,
							h.format(),
							h.columnHint(color)
						).text
				: undefined,
			other: t('chart.other')
		});
		const fmt = (c: ColumnKey) => (n: number) =>
			formatDerived(
				c,
				n,
				sampleOf(filtered, c),
				shared,
				h.format(),
				h.columnHint(c)
			).text;
		return {
			points,
			series,
			x: sc.x,
			y: sc.y,
			color,
			quadrants: sc.quadrants,
			split: sc.split,
			formatX: fmt(sc.x),
			formatY: fmt(sc.y)
		};
	});
}
