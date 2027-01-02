import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	SPLIT_SAMPLE,
	splitCandidates
} from '@arbitrary-ui/core/infer/shapes/bars';
import {
	edgeTable,
	pairedColumns
} from '@arbitrary-ui/core/infer/shapes/graph';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { filledSample } from '@arbitrary-ui/core/infer/sample.svelte';
import { inSentence, type Label } from '@arbitrary-ui/core/infer/keys';
import {
	summarize,
	type ColumnKey,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import {
	commonFields,
	histogram,
	holdsValue,
	leftOutOf,
	type ColumnKind,
	amountReader,
	readsOver,
	type ColumnReads
} from '@arbitrary-ui/core/infer/table';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import {
	holdsTimes,
	weekHourCounts,
	weekHourReader
} from '@arbitrary-ui/core/infer/shapes/week-hours';
import { scatterPoints, timesIn, whyNoDots } from '../charts/scatter-points';
import { chartParts, figureWriter } from './table-figures';
import { captionCounted } from './table-view';

/** Describes what a table hands its charts: its rows and columns, and how it names and shows them. */
export interface ChartsHost {
	fieldOptions: () => FieldOptions | undefined;
	/** Gives the rows as the table was given them, before addedColumns and conversions. */
	input: () => Row[];
	rows: () => Row[];
	/** Gives the rows matching the search and filters: what the charts draw. */
	filtered: () => Row[];
	columns: () => ColumnKey[];
	kindOf: (c: ColumnKey) => ColumnKind;
	/** Lists what a chart can count in a column. */
	offersOf: (c: ColumnKey) => readonly ColumnKind[];
	labelOf: (c: ColumnKey) => Label;
	optionsForColumn: (c: ColumnKey) => FieldOptions | undefined;
	format: () => FormatOptions;
	/** Writes a count in the reader's format. */
	count: (n: number) => string;
	/** Tells whether the column's amounts are in more than one currency. */
	mixedMoney: (c: ColumnKey) => boolean;
	/** Sets the `scatter` option as the reader chose it; `null` closes the dots. */
	setScatter: (scatter: NonNullable<FieldOptions['scatter']> | null) => void;
	/** Gives the `scatter` option as the file writes it, for its colors and quadrants when opened again. */
	fileScatter?: () => FieldOptions['scatter'];
	/**
	 * Draws the graph between two columns as the reader chose it (the `view`, `from` and `to` options):
	 * `null` closes the file's, `undefined` forgets the reader's.
	 */
	setGraph: (ends: [ColumnKey, ColumnKey] | null | undefined) => void;
	/** Gives the options that draw a graph as the file writes them. */
	fileGraph?: () => Pick<FieldOptions, 'view' | 'from' | 'to'>;
	isDateColumn: (c: ColumnKey) => boolean;
	/** Gives what reads a column's cells as they show. */
	readsOf: (c: ColumnKey) => ColumnReads;
	/** Sets the `weekHours` option as the reader chose it; `null` closes the heatmap. */
	setWeekHours: (column: ColumnKey | null) => void;
}

/**
 * Holds a chart the chart picker offers: what kind it is, its line's words (the chart's heading),
 * whether it shows, and what picking it does.
 */
export interface ChartChoice {
	kind: 'scatter' | 'histogram' | 'weekHours' | 'group' | 'treemap';
	label: string;
	shown: boolean;
	toggle: () => void;
}

type Ends = [ColumnKey, ColumnKey];
type Scatter = NonNullable<FieldOptions['scatter']>;

/** Reads the two columns a table's options draw a graph between, `from` first; undefined where they draw none. */
const endsOf = (
	o: Pick<FieldOptions, 'view' | 'from' | 'to'> | undefined
): Ends | undefined =>
	o?.view === 'graph' && o.from && o.to ? [o.from, o.to] : undefined;

/** Holds the charts a table opens above itself: a histogram, a scatter plot, a graph of its rows. */
export class TableChartState {
	#host: ChartsHost;

	histColumn = $state<ColumnKey>();
	/** Holds the rows as dots, a number or date column across and a number column up, as the `scatter` option shown says. */
	get scatterOf(): Scatter | undefined {
		return this.#host.fieldOptions()?.scatter;
	}

	/** Opens the dots on other columns, or closes them: the reader's choice. */
	set scatterOf(scatter: Scatter | undefined) {
		this.#host.setScatter(scatter ?? null);
	}

	/** Opens the dots on `x` against `y`: as the file draws them, where it draws those two. */
	#openScatter(x: ColumnKey, y: ColumnKey) {
		const file = this.#host.fileScatter?.();
		this.scatterOf = file?.x === x && file.y === y ? file : { x, y };
	}

	/** Holds the two columns each row joins when the rows show as a graph, as the `view`, `from` and `to` options shown say. */
	readonly graphEnds = $derived.by(() => endsOf(this.#host.fieldOptions()));

	/** Opens the graph between two columns, or draws the one open between others: the reader's choice. */
	openGraph(ends: Ends) {
		this.#host.setGraph(ends);
	}

	/** Closes the graph: the one the file draws shows again, or closes too where it is that one. */
	closeGraph() {
		const file = endsOf(this.#host.fileGraph?.());
		const mine = this.graphEnds;
		const same = file && mine?.every((c, i) => c === file[i]);
		this.#host.setGraph(same ? null : undefined);
	}

	constructor(host: ChartsHost) {
		this.#host = host;
	}

	/** Names the language the page's dates are written in. */
	get locale(): string | undefined {
		return this.#host.format().locale;
	}

	/** Tells whether the rows have a column, shown or hidden. */
	has = (c: ColumnKey) => {
		const h = this.#host;
		return (
			h.columns().includes(c)
			|| h
				.rows()
				.slice(0, SPLIT_SAMPLE)
				.some((r) => Object.hasOwn(r.cells, c))
		);
	};

	/** Holds the rows matching the search and filters, as links between the two columns' values. */
	readonly graph = $derived.by(
		() =>
			this.graphEnds
			&& edgeTable(
				this.#host.filtered(),
				this.graphEnds[0],
				this.graphEnds[1],
				this.#host.fieldOptions()?.title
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

	/**
	 * Lists the columns either end of the graph can take: any with text or numbers to link that aren't
	 * amounts, but the `other` end's. The `current` one is always listed.
	 */
	graphColumns(current: ColumnKey, other: ColumnKey): ColumnKey[] {
		const h = this.#host;
		const links = (c: ColumnKey) =>
			h.kindOf(c) !== 'measure'
			&& filledSample(h.rows(), c, SPLIT_SAMPLE).some((r) =>
				['string', 'number'].includes(typeof r.cells[c])
			);
		return h
			.columns()
			.filter((c) => c === current || (c !== other && links(c)));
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
			toggle: () => {
				if (shown) this.closeGraph();
				else this.openGraph(pair.ends);
			}
		};
	}

	/** Holds the date column whose moments show as a weekday × hour heatmap, as the `weekHours` option shown says. */
	get weekColumn(): ColumnKey | undefined {
		return this.#host.fieldOptions()?.weekHours;
	}

	set weekColumn(column: ColumnKey | undefined) {
		this.#host.setWeekHours(column ?? null);
	}

	/** Builds the column menu's weekday × hour line, for a date column with times of day among the first items that fill it. */
	weekHoursMenu(column: ColumnKey) {
		const h = this.#host;
		if (
			!h.isDateColumn(column)
			|| !holdsTimes(
				filledSample(h.rows(), column, SPLIT_SAMPLE).map(
					(r) => r.cells[column]
				),
				weekHourReader(column, h.format().timeZone, h.optionsForColumn(column))
			)
		)
			return undefined;
		return {
			shown: this.weekColumn === column,
			toggle: () =>
				(this.weekColumn = this.weekColumn === column ? undefined : column)
		};
	}

	/** Counts the rows matching the search and filters by the weekday and hour of the `weekHours` column. */
	readonly weekHours = $derived.by(() => {
		const h = this.#host;
		const c = this.weekColumn;
		if (!c || !h.columns().includes(c)) return undefined;
		return {
			column: c,
			...weekHourCounts(
				h.filtered().map((r) => r.cells[c]),
				weekHourReader(c, h.format().timeZone, h.optionsForColumn(c))
			),
			title: t('chart.weekHoursTitle', { column: h.labelOf(c) })
		};
	});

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
			toggle: () => {
				if (this.scatterOf?.x === column) this.scatterOf = undefined;
				// Columns tend to sit by what they relate to.
				else
					this.#openScatter(
						column,
						measures[(measures.indexOf(column) + 1) % measures.length]
					);
			}
		};
	}

	/** Opens the dots on `x` against `y`, or closes them where they show already. */
	#scatterChoice(x: ColumnKey, y: ColumnKey): ChartChoice {
		const shown = this.scatterOf?.x === x && this.scatterOf.y === y;
		return {
			kind: 'scatter',
			label: this.#scatterTitle(x, y),
			shown,
			toggle: () => {
				if (shown) this.scatterOf = undefined;
				else this.#openScatter(x, y);
			}
		};
	}

	#scatterTitle(x: ColumnKey, y: ColumnKey) {
		return t('chart.scatterTitle', {
			x: this.#host.labelOf(x),
			y: inSentence(this.#host.labelOf(y))
		});
	}

	/**
	 * Lists the charts the picker offers, each named as the chart's own heading: the table's, or with
	 * `column` those about it alone. The table's scatter is the one showing, else its first two
	 * amounts, else its first date and its amount; one column's is one against each other amount, and
	 * an amount's over the table's first date. A comparison's columns hold unrelated
	 * fields' values: it offers none.
	 */
	choices(column?: ColumnKey, comparison = false): ChartChoice[] {
		if (comparison) return [];
		const h = this.#host;
		const amounts = this.plottable();
		const scoped = column === undefined ? h.columns() : [column];
		const choices: ChartChoice[] = [];
		const sc = this.scatterOf;
		const dates = this.dateColumns();
		const across = [...amounts, ...dates];
		if (column === undefined) {
			const first = amounts.length >= 2 ? amounts : [dates[0], amounts[0]];
			const [x, y] =
				sc && across.includes(sc.x) && amounts.includes(sc.y)
					? [sc.x, sc.y]
					: first;
			if (x !== undefined && y !== undefined)
				choices.push(this.#scatterChoice(x, y));
		} else {
			if (across.includes(column))
				for (const y of amounts)
					if (y !== column) choices.push(this.#scatterChoice(column, y));
			if (amounts.includes(column) && dates.length)
				choices.push(this.#scatterChoice(dates[0], column));
		}
		for (const c of scoped.filter((c) => amounts.includes(c)))
			choices.push({
				kind: 'histogram',
				label: t('table.distribution', { column: inSentence(h.labelOf(c)) }),
				...this.histogramMenu(c)
			});
		for (const c of scoped) {
			const week = this.weekHoursMenu(c);
			if (week)
				choices.push({
					kind: 'weekHours',
					label: t('chart.weekHoursTitle', { column: h.labelOf(c) }),
					...week
				});
		}
		return choices;
	}

	/** Lists the date columns, which a scatter takes across. */
	dateColumns(): ColumnKey[] {
		return this.#host.columns().filter((c) => this.#host.isDateColumn(c));
	}

	/** Lists the columns a scatter offers: amounts, not identifiers. Those with a few amounts among texts come last. */
	plottable(): ColumnKey[] {
		const h = this.#host;
		const amounts = h
			.columns()
			.filter((c) => h.offersOf(c).includes('measure'));
		const mostly = amounts.filter((c) => h.kindOf(c) === 'measure');
		return [...mostly, ...amounts.filter((c) => !mostly.includes(c))];
	}

	/**
	 * Counts the distribution of one numeric column over the rows matching the search: one histogram per
	 * currency or unit where its amounts are in several, as €100 and ¥100 don't share a bin.
	 */
	readonly hist = $derived.by(() => {
		const h = this.#host;
		const c = this.histColumn;
		if (!c || !h.columns().includes(c)) return [];
		const filtered = h.filtered();
		const fieldOptions = h.optionsForColumn(c);
		const column = inSentence(h.labelOf(c));
		const reads = h.readsOf(c);
		return this.#partsOf(c, filtered).flatMap((part) => {
			const { currency, rows } = part;
			const read = amountReader(readsOver(reads, rows));
			const data = histogram(rows.flatMap((r) => read(r.cells[c]) ?? []));
			if (!data) return [];
			return [
				{
					key: currency,
					data,
					title: captionCounted(
						t('table.distribution', {
							column: currency
								? t('table.inCurrency', { measure: column, currency })
								: column
						}),
						leftOutOf(rows, c, 'sum', reads),
						h.count
					),
					format: figureWriter(c, part, reads, h.format(), fieldOptions)
				}
			];
		});
	});

	/** Lists the columns a scatter can color its dots by: a handful of values each. */
	readonly colorColumns = $derived.by(() => {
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

	/** Splits `rows` into those whose amounts of column `c` one scale can hold. */
	#partsOf(c: ColumnKey, rows: Row[]) {
		const h = this.#host;
		return chartParts(
			c,
			rows,
			h.readsOf(c),
			h.mixedMoney(c),
			h.optionsForColumn(c)
		);
	}

	/**
	 * Lays the rows matching the search out as dots: one plot per currency or unit where an axis holds amounts
	 * in several, as €100 and ¥100 don't share a scale.
	 */
	readonly scatter = $derived.by(() => {
		const sc = this.scatterOf;
		if (!sc) return [];
		const timeOf = this.#timeOf(sc.x);
		return this.#partsOf(sc.x, this.#host.filtered()).flatMap((px) =>
			this.#partsOf(sc.y, px.rows).map((py) =>
				this.#scatterPart(sc, py.rows, px, py, timeOf)
			)
		);
	});

	/** Gives what reads column `c`'s amounts as its cells show them. */
	#amountsOf = (c: ColumnKey) =>
		amountReader(readsOver(this.#host.readsOf(c), this.#host.filtered()));

	/** Builds what reads `c`'s cells as the times they show; undefined for a column that isn't dates. */
	#timeOf(c: ColumnKey) {
		const h = this.#host;
		if (!h.isDateColumn(c)) return undefined;
		return timesIn(c, h.format(), h.optionsForColumn(c));
	}

	/** Says why a scatter has no dot, and what it needs. */
	#noDots(sc: Scatter, timeOf?: (r: Row) => number | undefined): string {
		const h = this.#host;
		const no = whyNoDots(
			h.rows(),
			sc.x,
			sc.y,
			this.has,
			this.#amountsOf,
			timeOf
		);
		switch (no.why) {
			case 'missing':
				return t('chart.scatterNoColumn', { column: no.column });
			case 'across':
				return t('chart.scatterNoAcross', { column: h.labelOf(no.column) });
			case 'up':
				return t('chart.scatterNoUp', { column: h.labelOf(no.column) });
			case 'pairs':
				return t('chart.scatterNoPairs', {
					x: h.labelOf(sc.x),
					y: h.labelOf(sc.y)
				});
		}
	}

	/**
	 * Builds one plot of `rows`, its axes' amounts in the currencies or units of `px` and `py`.
	 * With `timeOf`, dates go across.
	 */
	#scatterPart(
		sc: Scatter,
		rows: Row[],
		px: ReturnType<typeof chartParts>[number],
		py: ReturnType<typeof chartParts>[number],
		timeOf?: (r: Row) => number | undefined
	) {
		const h = this.#host;
		const [cx, cy] = [px.currency, py.currency];
		const color =
			sc.color && this.colorColumns.includes(sc.color) ? sc.color : undefined;
		const shared = commonFields(rows);
		const named = (label: string, currency: string) =>
			currency ? t('table.inCurrency', { measure: label, currency }) : label;
		// A plain lookup: nothing watches it change.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const own = new Map(h.filtered().map((r) => [r.key, r]));
		const { points, series } = scatterPoints(rows, sc.x, sc.y, {
			amountsOf: this.#amountsOf,
			// Named by the row as it is: its numbers here may be in another unit.
			labelOf: (r) =>
				summarize((own.get(r.key) ?? r).cells, h.fieldOptions()?.title),
			colorOf: color
				? (r) =>
						formatValue(
							color,
							r.cells[color],
							r.cells,
							h.format(),
							h.optionsForColumn(color)
						).text
				: undefined,
			timeOf,
			other: t('chart.other')
		});
		const filled = rows.filter(
			(r) => holdsValue(r.cells[sc.x]) && holdsValue(r.cells[sc.y])
		).length;
		const fmt = (c: ColumnKey, { unit }: typeof px) =>
			figureWriter(
				c,
				{ rows, unit },
				h.readsOf(c),
				h.format(),
				h.optionsForColumn(c)
			);
		return {
			key: `${cx}\u0000${cy}`,
			title: captionCounted(
				t('chart.scatterTitle', {
					x: named(h.labelOf(sc.x), cx),
					y: named(inSentence(h.labelOf(sc.y)), cy)
				}),
				// An item is a dot where both its cells are amounts, or a date across. With no dot, `nothing` says why.
				points.length && filled > points.length
					? { of: filled, count: filled - points.length }
					: undefined,
				h.count
			),
			points,
			nothing: points.length ? undefined : this.#noDots(sc, timeOf),
			/** Writes a dot's date as its cell shows it; unset where numbers go across. */
			formatDate:
				timeOf
				&& ((date: unknown) =>
					formatValue(sc.x, date, shared, h.format(), h.optionsForColumn(sc.x))
						.text),
			series,
			x: sc.x,
			y: sc.y,
			color,
			quadrants: sc.quadrants,
			split: sc.split,
			formatX: fmt(sc.x, px),
			formatY: fmt(sc.y, py)
		};
	}
}
