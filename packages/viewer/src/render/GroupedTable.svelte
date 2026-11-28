<script lang="ts">
	import type { Snippet } from 'svelte';
	import { setOwn } from '@arbitrary-ui/core/infer/record';
	import {
		splitCandidates,
		stackable,
		stackBars,
		type Stack
	} from '@arbitrary-ui/core/infer/bars';
	import type { DateBucket } from '@arbitrary-ui/core/infer/buckets';
	import { amountOf, isEmpty } from '@arbitrary-ui/core/infer/guards';
	import { sumOfAmounts } from '@arbitrary-ui/core/infer/exact-sum';
	import type {
		ChartKind,
		FieldOptions,
		Path
	} from '@arbitrary-ui/core/infer/aui';
	import { inSentence } from '@arbitrary-ui/core/infer/keys';
	import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
	import {
		commonFields,
		GROUP_COUNT,
		GROUP_ROWS,
		groupAggKey,
		type Aggregate
	} from '@arbitrary-ui/core/infer/table';
	import { formatValue } from '@arbitrary-ui/core/infer/values';
	import { calendarUnit, t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { spread } from '@arbitrary-ui/core/infer/spread';
	import BarChart from './BarChart.svelte';
	import BoxPlot from './BoxPlot.svelte';
	import { countFormatter, settings } from './context';
	import GroupToolbar from './GroupToolbar.svelte';
	import LineChart from './LineChart.svelte';
	import PieChart, { foldSlices, type Slice } from './PieChart.svelte';
	import TableView from './TableView.svelte';
	import TreemapChart from './TreemapChart.svelte';
	import { aggregatedColumns, groupBucket, groupedRows } from './table-figures';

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
		aggregateOf,
		aggLabel,
		labelOf,
		isDateColumn,
		optionsOf,
		mixedMoney,
		overrides,
		pageSize,
		path,
		depth,
		nested,
		dateBucket = $bindable(),
		chart = $bindable(),
		split = $bindable(),
		measure = $bindable(),
		onungroup,
		ongroup,
		children
	}: {
		group: ColumnKey;
		/** Holds every row, for counting and for what the bars can stack by. */
		rows: Row[];
		/** Holds the rows on show: what's filtered or searched out is in no group. */
		filtered: Row[];
		columns: ColumnKey[];
		aggregateOf: (c: ColumnKey) => Aggregate | null | undefined;
		aggLabel: (fn: Aggregate, c: ColumnKey) => string;
		labelOf: (c: ColumnKey) => string;
		isDateColumn: (c: ColumnKey) => boolean;
		optionsOf: (c: string) => FieldOptions | undefined;
		/** Tells whether a money column has rows that don't share one currency. */
		mixedMoney: (c: ColumnKey) => boolean;
		/** Holds options the groups' table takes over as its own (see TableView's columnOverrides). */
		overrides: Record<string, FieldOptions>;
		/** Holds the page size the table's options set: the groups page by it too. */
		pageSize: number | undefined;
		path: Path;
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
			dateBucket !== 'exact' && isDateColumn(group)
		)
	);

	const grouped = $derived.by(() => {
		const aggs = aggregatedColumns(columns, aggregateOf);
		const b = bucket;
		const g = groupedRows(filtered, group, aggs, b, s.format);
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
			// A sum reads `Σ Revenue`, as a list's sum pulled up into a column does.
			names[key] =
				fn === 'sum'
					? t('table.sumOf', { column: labelOf(c) })
					: t('group.aggregateOf', {
							aggregate: aggLabel(fn, c),
							column: inSentence(labelOf(c))
						});
		}
		return {
			...g,
			labels: names,
			calculated
		};
	});

	/** Lists the rows' number columns: what a spread can show per group, and what the other charts sum. */
	const numberColumns = $derived(
		columns
			.filter(
				(c) =>
					c !== group
					&& rows.some((r) => typeof r.cells[c] === 'number')
					&& rows.every(
						(r) => r.cells[c] == null || typeof r.cells[c] === 'number'
					)
			)
			.map((c) => ({ key: c, label: labelOf(c) }))
	);
	/**
	 * Lists count, plus the sum of every number column: the chart sums one whether or not the table
	 * shows its total.
	 */
	const measures = $derived([
		{ key: GROUP_COUNT, label: t('aggregate.count') },
		...columns
			.filter(
				(c) =>
					c !== group
					&& (aggregateOf(c) === 'sum'
						|| numberColumns.some((n) => n.key === c))
			)
			.map((c) => {
				const label = t('table.sumOf', { column: labelOf(c) });
				return {
					key: c,
					label: mixedMoney(c)
						? t('group.mixedCurrencies', { measure: label })
						: label
				};
			})
	]);
	const chartMeasure = $derived(
		measures.find((m) => m.key === measure) ?? measures[0]
	);
	const spreadColumn = $derived(
		numberColumns.find((m) => m.key === measure) ?? numberColumns[0]
	);
	const spreadChart = $derived.by(() => {
		if (drawn !== 'spread' || !spreadColumn) return undefined;
		const c = spreadColumn.key;
		const common = commonFields(filtered);
		const groups = grouped.rows.flatMap((r) => {
			const members = r.cells[GROUP_ROWS] as Record<string, unknown>[];
			const s = spread(members.flatMap((m) => amountOf(m[c]) ?? []));
			return s ? [{ label: groupLabel(r), spread: s }] : [];
		});
		// Periods stay in time order; categories rank by their middle value.
		if (!bucket) groups.sort((a, b) => b.spread.median - a.spread.median);
		return {
			groups,
			title: t('group.chartTitle', {
				measure: spreadColumn.label,
				group: inSentence(labelOf(group))
			}),
			format: (n: number) =>
				formatValue(c, n, common, s.format, optionsOf(c)).text
		};
	});
	/**
	 * Draws each group's sums as bars in their own cells, so the table reads as its chart, and its
	 * count as a bar behind its items: "[3 items]" already says the number. Mixed currencies are
	 * left alone: their bars would compare what can't be compared. A scale the options or the menu
	 * chose wins.
	 */
	const barred = $derived({
		...overrides,
		[GROUP_ROWS]: { scale: 'bar' as const, ...overrides[GROUP_ROWS] },
		...Object.fromEntries(
			measures
				.filter((m) => aggregateOf(m.key) === 'sum' && !mixedMoney(m.key))
				.map((m) => [m.key, { scale: 'bar' as const, ...overrides[m.key] }])
		)
	});

	/** Gives a group's count, or its sum of a column: the table's total if it shows one, else added up here. */
	function measureOf(r: Row, key: ColumnKey): number {
		if (key === GROUP_COUNT || aggregateOf(key) === 'sum')
			return amountOf(r.cells[key]) ?? NaN;
		const members = r.cells[GROUP_ROWS] as Record<string, unknown>[];
		return Number(sumOfAmounts(members.map((m) => m[key])) ?? 0);
	}
	/** Writes a chart's measure as text: a count plainly, an amount the way its column shows it. */
	function measureText(key: string, n: number, cells: unknown): string {
		return key === GROUP_COUNT
			? count(n)
			: formatValue(key, n, cells, s.format, optionsOf(key)).text;
	}
	function groupLabel(r: Row): string {
		const raw = r.cells[group];
		return isEmpty(raw)
			? t('common.empty')
			: formatValue(group, raw, r.cells, s.format, optionsOf(group)).text;
	}

	/** Lists each group's share of the measure, for a pie or a treemap, with the chart's title. */
	const shares = $derived.by(() => {
		const m = chartMeasure;
		const slices: Slice[] = grouped.rows.map((r) => {
			const n = measureOf(r, m.key);
			return {
				label: groupLabel(r),
				value: n,
				display: measureText(m.key, n, r.cells)
			};
		});
		return {
			slices,
			title: t('group.chartTitle', {
				measure: m.label,
				group: inSentence(labelOf(group))
			})
		};
	});
	const pie = $derived.by(() => {
		// The summed rows' shared fields: all in EUR, an "Other" slice reads in euros too.
		const common = commonFields(filtered);
		const m = chartMeasure;
		return {
			slices: foldSlices(shares.slices, (n) => measureText(m.key, n, common)),
			title: shares.title
		};
	});

	/** A line runs over time: grouped by anything else, the same choice draws bars. */
	const drawn = $derived(chart === 'line' && !bucket ? 'bars' : chart);

	/** Lists columns the bars can stack by, or the lines split by: a handful of values, and the measure is in the rows. */
	const splits = $derived.by(() => {
		if (drawn !== 'bars' && drawn !== 'line') return [];
		const m = chartMeasure.key;
		if (m !== GROUP_COUNT && !rows.some((r) => typeof r.cells[m] === 'number'))
			return [];
		return splitCandidates(
			rows.map((r) => r.cells),
			columns.filter((c) => c !== group)
		);
	});
	const activeSplit = $derived(
		split && splits.includes(split) ? split : undefined
	);

	const bars = $derived.by(() => {
		if (drawn !== 'bars' && drawn !== 'line') return undefined;
		const m = chartMeasure;
		// Once, not per bar: the summed rows' shared fields, e.g. one currency for every total.
		const common = commonFields(filtered);
		const sp = activeSplit;
		let stack: Stack = sp
			? stackBars(
					grouped.rows.map((r) => ({
						label: groupLabel(r),
						members: r.cells[GROUP_ROWS] as Record<string, unknown>[]
					})),
					sp,
					m.key === GROUP_COUNT ? undefined : m.key,
					(raw) => formatValue(sp, raw, undefined, s.format, optionsOf(sp)).text
				)
			: {
					series: [{ key: m.key, label: m.label }],
					bars: grouped.rows.map((r) => {
						const n = measureOf(r, m.key);
						const v = Number.isFinite(n) ? n : 0;
						return {
							label: groupLabel(r),
							values: [v],
							total: v
						};
					}),
					other: false,
					clipped: false,
					notAmounts: false
				};
		// Split bars stack: a segment below zero is left out here, so they rank by what's drawn. Lines keep it.
		if (sp && drawn === 'bars') stack = stackable(stack);
		// Periods stay in time order; categories rank by what's measured, not by row count.
		if (!bucket) stack.bars.sort((a, b) => b.total - a.total);
		const names = {
			measure: m.label,
			group: inSentence(labelOf(group))
		};
		return {
			stack,
			format: (n: number) => measureText(m.key, n, common),
			vertical: !!bucket,
			title: sp
				? t('group.chartTitleSplit', {
						...names,
						split: inSentence(labelOf(sp))
					})
				: t('group.chartTitle', names)
		};
	});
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
		columns={!!bucket}
		spreadable={numberColumns.length > 0}
		measures={drawn === 'spread' ? numberColumns : measures}
		bind:measure
		{splits}
		bind:split
		splitLabel={(c) => inSentence(labelOf(c))}
	>
		{@render children()}
	</GroupToolbar>
	{#if bars && drawn === 'line'}
		<LineChart
			stack={bars.stack}
			title={bars.title}
			format={bars.format}
		/>
	{:else if bars}
		<BarChart
			stack={bars.stack}
			title={bars.title}
			format={bars.format}
			vertical={bars.vertical}
		/>
	{/if}
	{#if spreadChart}
		<BoxPlot
			groups={spreadChart.groups}
			title={spreadChart.title}
			format={spreadChart.format}
		/>
	{/if}
	{#if drawn === 'pie'}
		<PieChart
			slices={pie.slices}
			title={pie.title}
			ontreemap={() => (chart = 'treemap')}
		/>
	{:else if drawn === 'treemap'}
		<TreemapChart
			cells={shares.slices}
			title={shares.title}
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
		groupable={false}
		columnOverrides={barred}
		{depth}
		{nested}
		belowToolbar={grouping}
	/>
{/key}
