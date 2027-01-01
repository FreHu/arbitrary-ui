<script
	lang="ts"
	module
>
	// Loads views only some documents need when one first shows (lazy.ts).
	import { lazy } from '../lazy';
	const BarChart = lazy(() => import('../charts/BarChart.svelte'));
	const BoxPlot = lazy(() => import('../charts/BoxPlot.svelte'));
	const LineChart = lazy(() => import('../charts/LineChart.svelte'));
	const TreemapChart = lazy(() => import('../charts/TreemapChart.svelte'));
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { setOwn } from '@arbitrary-ui/core/infer/record';
	import {
		bucketDateRange,
		type DateBucket
	} from '@arbitrary-ui/core/infer/shapes/buckets';
	import {
		valueKey,
		type ColumnFilter
	} from '@arbitrary-ui/core/infer/filters';
	import type {
		ChartKind,
		FieldOptions,
		Path
	} from '@arbitrary-ui/core/infer/aui';
	import { measureParts } from '@arbitrary-ui/core/infer/aui';
	import { measuresCount } from '@arbitrary-ui/core/infer/column-names';
	import { inSentence } from '@arbitrary-ui/core/infer/keys';
	import {
		columnKey,
		KEY_COLUMN,
		type ColumnKey,
		type Row
	} from '@arbitrary-ui/core/infer/shape';
	import {
		GROUP_ROWS,
		groupAggKey,
		type Aggregate,
		type ValueText,
		type ColumnReads
	} from '@arbitrary-ui/core/infer/table';
	import { calendarUnit, t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter, settings } from '../context';
	import { cellPath, placedAt, type Gathered, type PlaceOf } from './cells';
	import {
		barsOf,
		chartKinds,
		drawnChart,
		groupFilterKey,
		measuresOf,
		numberColumnsOf,
		pickedMeasure,
		pieOf,
		sharesOf,
		spreadChartOf,
		splitsOf,
		type GroupChartInputs
	} from './group-charts';
	import GroupToolbar from './GroupToolbar.svelte';
	import type { ChartChoice } from './table-charts.svelte';
	import PieChart from '../charts/PieChart.svelte';
	import TableView from './TableView.svelte';
	import {
		aggregatedColumns,
		groupAverageText,
		groupBucket,
		groupedRows,
		groupFiguresLeftOut,
		groupFiguresPerCurrency,
		mixesUnits
	} from './table-figures';
	import { countedOf, mixedTitle, totalTitle } from './table-view';

	/**
	 * Groups a table by one column: one row per value (or per period of a date column), its
	 * toolbar, a chart of a measure over the groups, and the groups as a table of their own that
	 * sorts, searches and pages. The choices are the table's, bound here, so they outlast
	 * ungrouping.
	 */
	let {
		group,
		rows,
		filtered,
		columns,
		hasColumn,
		aggregateOf,
		aggLabel,
		labelOf,
		isDateColumn,
		optionsOf,
		readsOf,
		mixedMoney,
		overrides,
		pageSize,
		path,
		placeOf,
		depth,
		nested,
		dateBucket = $bindable(),
		chart = $bindable(),
		split = $bindable(),
		measure = $bindable(),
		onungroup,
		ongroup,
		onfiltergroup,
		children
	}: {
		group: ColumnKey;
		/** Holds every row, for counting and for what the bars can stack by. */
		rows: Row[];
		/** Holds the rows on show: what's filtered or searched out is in no group. */
		filtered: Row[];
		columns: ColumnKey[];
		/** Tells whether the table has a column, shown or hidden. */
		hasColumn: (c: string) => boolean;
		aggregateOf: (c: ColumnKey) => Aggregate | null | undefined;
		aggLabel: (fn: Aggregate, c: ColumnKey) => string;
		labelOf: (c: ColumnKey) => string;
		isDateColumn: (c: ColumnKey) => boolean;
		optionsOf: (c: string) => FieldOptions | undefined;
		/** Gives the reader of a column of dates. */
		readsOf: (c: ColumnKey) => ColumnReads;
		/** Tells whether a money column has rows that don't share one currency. */
		mixedMoney: (c: ColumnKey) => boolean;
		/** Holds options the groups' table takes over as its own (see TableView's columnOverrides). */
		overrides: Record<string, FieldOptions>;
		/** Holds the page size the table's options set: the groups page by it too. */
		pageSize: number | undefined;
		path: Path;
		/** Finds where a cell of the table's rows sits, for rows gathered from many places (see TableView). */
		placeOf: PlaceOf | undefined;
		depth: number;
		nested: boolean;
		/** Holds the user's period; unset picks one from the dates' span. */
		dateBucket: DateBucket | 'exact' | undefined;
		chart: ChartKind | undefined;
		split: ColumnKey | undefined;
		measure: ColumnKey;
		onungroup: () => void;
		/** Groups by another column instead. */
		ongroup: (c: ColumnKey) => void;
		/** Filters the source table to the clicked chart item's rows and returns to it. */
		onfiltergroup?: (filters: [ColumnKey, ColumnFilter][]) => void;
		/** Adds more of the toolbar's row: maximizing, the filters. */
		children: Snippet;
	} = $props();

	const s = settings();
	const count = countFormatter();

	/** A date column groups by period: by exact timestamp, every row is its own group. */
	const bucket = $derived(
		groupBucket(
			filtered,
			group,
			dateBucket,
			dateBucket !== 'exact' && isDateColumn(group),
			s.format,
			optionsOf(group)
		)
	);

	const grouped = $derived.by(() => {
		const aggs = aggregatedColumns(columns, aggregateOf);
		const b = bucket;
		const g = groupedRows(
			filtered,
			group,
			aggs,
			b,
			s.format,
			optionsOf(group),
			readsOf
		);
		const names: Record<string, string> = {
			[GROUP_ROWS]: t('common.items')
		};
		if (b)
			setOwn(
				names,
				group,
				t('group.bucketedColumn', {
					column: labelOf(group),
					bucket: calendarUnit(b)
				})
			);
		const calculated: ColumnKey[] = [];
		for (const [c, fn] of aggs) {
			if (c === group) continue;
			const key = fn === 'count' || fn === 'distinct' ? groupAggKey(fn, c) : c;
			calculated.push(key);
			// A sum reads `∑ Revenue`, as a list's sum added as a column does.
			setOwn(
				names,
				key,
				fn === 'sum'
					? t('table.sumOf', { column: labelOf(c) })
					: t('group.aggregateOf', {
							aggregate: aggLabel(fn, c),
							column: inSentence(labelOf(c))
						})
			);
		}
		return {
			...g,
			aggregates: new Map(aggs.filter(([c]) => c !== group)),
			labels: names,
			calculated,
			leftOut: groupFiguresLeftOut(
				g.rows,
				aggs.filter(([c]) => c !== group),
				{ format: s.format, optionsOf, readsOf }
			),
			perCurrency: groupFiguresPerCurrency(
				g.rows,
				aggs.filter(
					([c]) => c !== group && (mixedMoney(c) || readsOf(c).units)
				),
				{ format: s.format, optionsOf, readsOf }
			)
		};
	});

	/** Holds each group's items as the keys of the table's rows, by the group's key. */
	const members = $derived.by(() => {
		const keyOf = new Map(filtered.map((r) => [r.cells, r.key]));
		return new Map(
			grouped.rows.map((g) => [
				String(g.key),
				(g.cells[GROUP_ROWS] as Row['cells'][]).map((c) => keyOf.get(c))
			])
		);
	});
	/** Finds the group that holds each of the table's rows, by the row's key. */
	const groupOf = $derived(
		new Map(
			[...members].flatMap(([g, keys]) => keys.map((k) => [String(k), g]))
		)
	);
	/** Finds where a cell of the table's rows sits in the document. */
	const sourcePlace: PlaceOf = (k, c) =>
		placeOf?.(k, c) ?? cellPath(path, k, c);
	/**
	 * Leads a find or a reveal of one of the table's rows to the group holding it, and gives a group's
	 * items their places in the document, so their cells carry them.
	 */
	const gathered: Gathered = {
		holderOf(at) {
			// The key column's place is the row's own.
			const k = placedAt(
				filtered,
				[KEY_COLUMN, ...columns],
				sourcePlace,
				at
			)?.row;
			const g = k === undefined ? undefined : groupOf.get(String(k));
			return g === undefined ? undefined : { row: g, column: GROUP_ROWS };
		},
		itemsOf(g, c) {
			const keys = c === GROUP_ROWS ? members.get(String(g)) : undefined;
			return (
				keys && {
					placeOf: (i, col) => {
						const k = typeof i === 'number' ? keys[i] : undefined;
						return k === undefined ? undefined : sourcePlace(k, col);
					},
					options: overrides
				}
			);
		}
	};

	/** Finds a group's figure in a column of several currencies, which copies take in place of its cell's number. */
	const currencyFigure = (r: Row, c: ColumnKey) =>
		grouped.perCurrency.get(r.key)?.get(c);

	/**
	 * Gives a group's figure as text where its cell says too little (cells left out, amounts in several currencies) or
	 * too much: every digit of an average.
	 */
	const figureText = (r: Row, c: ColumnKey) => {
		const short = grouped.leftOut.get(r.key)?.get(c);
		if (short)
			return {
				text: `${short.text} · ${countedOf(short.leftOut, count)}`,
				title: totalTitle(short, aggLabel(short.fn, c), count)
			};
		const figure = currencyFigure(r, c);
		if (figure?.several)
			return { text: figure.text, title: mixedTitle(figure.several) };
		if (figure?.inUnit) return { text: figure.text };
		const fn = grouped.aggregates.get(c);
		const text =
			fn
			&& groupAverageText(r, c, fn, { format: s.format, optionsOf, readsOf });
		return text ? { text } : undefined;
	};

	/** Holds the column the chart adds up, without the currency picked of it. */
	const measured = $derived(columnKey(measureParts(measure).column));
	/** Holds what the charts are drawn from; the chart maths is in group-charts.ts. */
	const inputs: GroupChartInputs = $derived({
		group,
		rows,
		filtered,
		// A measure adds up a hidden column too.
		columns:
			columns.includes(measured) || !hasColumn(measured)
				? columns
				: [...columns, measured],
		groups: grouped.rows,
		bucket,
		aggregateOf,
		labelOf,
		optionsOf,
		sourceOf: (c) => readsOf(c).source,
		mixedMoney,
		format: s.format,
		count
	});

	const numberColumns = $derived(numberColumnsOf(inputs));
	const measures = $derived(measuresOf(inputs, numberColumns));
	/**
	 * Says why there is no chart of the measure an option names: no such column, or no number in it. Drawing
	 * counts in its place would pass them off as its amounts.
	 */
	const noMeasure = $derived.by(() => {
		if (!chart || pickedMeasure(measures, measure)) return undefined;
		if (measuresCount(measure, hasColumn)) return undefined;
		return hasColumn(measured)
			? t('chart.measureNoNumbers', { column: labelOf(measured) })
			: t('chart.measureNoColumn', { column: measured });
	});
	const chartMeasure = $derived(
		pickedMeasure(measures, measure) ?? measures[0]
	);
	const spreadColumn = $derived(
		pickedMeasure(numberColumns, measure) ?? numberColumns[0]
	);
	const drawn = $derived(noMeasure ? undefined : drawnChart(chart, bucket));
	/** Lists the charts the grouping bar's drop-down offers, for the … menu's chart picker too. */
	const groupCharts = $derived(
		grouped.rows.length < 2
			? []
			: chartKinds(!!bucket, numberColumns.length > 0).map(
					([kind, label]): ChartChoice => ({
						kind: 'group',
						label,
						shown: chart === kind,
						toggle: () => (chart = chart === kind ? undefined : kind)
					})
				)
	);
	const boxPlotChart = $derived(
		drawn === 'boxPlot' && spreadColumn
			? spreadChartOf(inputs, spreadColumn)
			: undefined
	);
	const shares = $derived(sharesOf(inputs, chartMeasure));
	const pie = $derived(pieOf(inputs, chartMeasure, shares));
	const splits = $derived(
		drawn === 'bar' || drawn === 'column' || drawn === 'line'
			? splitsOf(inputs, chartMeasure)
			: []
	);
	const activeSplit = $derived(
		split && splits.includes(split) ? split : undefined
	);
	const bars = $derived(
		drawn === 'bar' || drawn === 'column' || drawn === 'line'
			? barsOf(inputs, chartMeasure, activeSplit, drawn)
			: undefined
	);
	/**
	 * Draws each group's sums as bars in their own cells, so the table reads as its chart, and its
	 * count as a bar behind its items: "[3 items]" already says the number. Mixed currencies are
	 * left alone: their bars would compare what can't be compared. A scale the options or the menu
	 * chose wins.
	 */
	const barred = $derived({
		...overrides,
		// Its cells hold the figures in one unit already, whatever unit a group's items state.
		...Object.fromEntries(
			columns.flatMap((c) => {
				const unit = readsOf(c).units?.all;
				return unit
					? [[c, { ...overrides[c], ...unit.options(optionsOf(c)) }]]
					: [];
			})
		),
		[GROUP_ROWS]: { scale: 'bar' as const, ...overrides[GROUP_ROWS] },
		...Object.fromEntries(
			measures
				.filter(
					(m) =>
						aggregateOf(m.key) === 'sum'
						&& !mixedMoney(m.key)
						&& !mixesUnits(m.key, filtered, readsOf(m.key))
				)
				.map((m) => [
					m.key,
					{
						scale: 'bar' as const,
						...overrides[m.key],
						...readsOf(m.key).units?.all?.options(optionsOf(m.key))
					}
				])
		)
	});

	/** Makes the filter that keeps the group of no period: the empty cells, and any text that is no date. */
	function undatedFilter(): ColumnFilter {
		const undated = grouped.rows.find((r) => groupFilterKey(inputs, r) === '');
		const members = (undated?.cells[GROUP_ROWS] ?? []) as Row['cells'][];
		const keep = new Set(
			members.map((m) =>
				valueKey(m[group], optionsOf(group)?.title, s.format.locale)
			)
		);
		return [...keep].some(Boolean)
			? { kind: 'values', keep }
			: { kind: 'empty' };
	}

	function groupFilterFor(
		key: string | undefined,
		foldedKeys?: string[]
	): ColumnFilter | undefined {
		if (foldedKeys?.length) {
			if (bucket) return undefined;
			return { kind: 'values', keep: new Set(foldedKeys as ValueText[]) };
		}
		if (key === undefined) return undefined;
		if (key === '') return bucket ? undatedFilter() : { kind: 'empty' };
		if (bucket) {
			const r = bucketDateRange(key, bucket);
			return r ? { kind: 'dates', from: r.from, to: r.to } : undefined;
		}
		return { kind: 'values', keep: new Set([key as ValueText]) };
	}

	function pickChartGroup(
		key: string | undefined,
		foldedKeys?: string[],
		seriesIndex = -1
	) {
		if (!onfiltergroup) return;
		const gf = groupFilterFor(key, foldedKeys);
		if (!gf) return;
		const next: [ColumnKey, ColumnFilter][] = [[group, gf]];
		if (activeSplit && bars && seriesIndex >= 0) {
			const s = bars.stack.series[seriesIndex];
			if (s && !s.folded) {
				next.push([
					activeSplit,
					s.key === ''
						? { kind: 'empty' }
						: { kind: 'values', keep: new Set([s.key as ValueText]) }
				]);
			}
		}
		onfiltergroup(next);
	}
</script>

<!-- Under the groups' search and paging: what they are grouped by, and their chart. -->
{#snippet grouping()}
	<GroupToolbar
		{group}
		groupable={columns}
		{labelOf}
		{ongroup}
		groupCount={grouped.rows.length}
		dated={isDateColumn(group)}
		bucket={dateBucket ?? bucket ?? 'exact'}
		onbucket={(b) => (dateBucket = b)}
		{onungroup}
		bind:chart
		overTime={!!bucket}
		spreadable={numberColumns.length > 0}
		measures={chart === 'boxPlot' ? numberColumns : measures}
		unmeasured={!!noMeasure}
		bind:measure
		{splits}
		bind:split
		splitLabel={(c) => inSentence(labelOf(c))}
	>
		{@render children()}
	</GroupToolbar>
	{#if noMeasure}
		<p class="au-no-measure note small-note">{noMeasure}</p>
	{:else if bars && drawn === 'line' && bucket}
		<LineChart
			stack={bars.stack}
			period={bucket}
			locale={s.format.locale}
			title={bars.title}
			format={bars.format}
			onpick={onfiltergroup
				? (i) => pickChartGroup(bars.stack.bars[i]?.key)
				: undefined}
		/>
	{:else if bars}
		<BarChart
			stack={bars.stack}
			title={bars.title}
			format={bars.format}
			vertical={bars.vertical}
			period={bucket}
			onpick={onfiltergroup
				? ({ bar, series }) =>
						pickChartGroup(bars.stack.bars[bar]?.key, undefined, series)
				: undefined}
		/>
	{/if}
	{#if boxPlotChart}
		<BoxPlot
			groups={boxPlotChart.groups}
			title={boxPlotChart.title}
			format={boxPlotChart.format}
			onpick={onfiltergroup
				? (i) => pickChartGroup(boxPlotChart.groups[i]?.key)
				: undefined}
		/>
	{/if}
	{#if drawn === 'pie'}
		<PieChart
			slices={pie.slices}
			title={pie.title}
			ontreemap={() => (chart = 'treemap')}
			onpick={onfiltergroup
				? (s) => pickChartGroup(s.key, s.foldedKeys)
				: undefined}
		/>
	{:else if drawn === 'treemap'}
		<TreemapChart
			cells={shares.slices}
			title={shares.title}
			onpick={onfiltergroup ? (c) => pickChartGroup(c.key) : undefined}
		/>
	{/if}
{/snippet}
<!-- Keyed so a new grouping starts fresh, every group closed. -->
{#key group}
	<TableView
		columns={grouped.columns}
		rows={grouped.rows}
		fieldOptions={pageSize ? { pageSize } : undefined}
		{path}
		labels={grouped.labels}
		calculated={grouped.calculated}
		cellText={figureText}
		figureOf={currencyFigure}
		groupable={false}
		columnOverrides={barred}
		itemReads={readsOf}
		{depth}
		{nested}
		belowToolbar={grouping}
		{groupCharts}
		{gathered}
	/>
{/key}
