<script
	lang="ts"
	module
>
	// Loads views only some documents need when one first shows (lazy.ts).
	import { lazy } from '../lazy';
	const GraphView = lazy(() => import('../diagram/GraphView.svelte'));
	const HistogramChart = lazy(() => import('../charts/HistogramChart.svelte'));
	const ScatterChart = lazy(() => import('../charts/ScatterChart.svelte'));
</script>

<script lang="ts">
	import type { Label } from '@arbitrary-ui/core/infer/keys';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import type { BarSpan } from './distribution-filter';
	import type { TableChartState } from './table-charts.svelte';

	let {
		charts,
		labelOf,
		onpickhist
	}: {
		charts: TableChartState;
		labelOf: (c: ColumnKey) => Label;
		/** Filters the table to the rows in a clicked histogram bin. */
		onpickhist?: (column: ColumnKey, bin: BarSpan) => void;
	} = $props();

	const hist = $derived(charts.hist);
	const scatters = $derived(charts.scatter);
	const graph = $derived(charts.graph);
</script>

{#each hist as h (h.key)}
	<HistogramChart
		data={h.data}
		title={h.title}
		format={h.format}
		onclose={() => (charts.histColumn = undefined)}
		onpick={onpickhist && charts.histColumn
			? (i) =>
					onpickhist(charts.histColumn!, {
						from: h.data.edges[i],
						to: h.data.edges[i + 1],
						dates: false,
						discrete: h.data.discrete
					})
			: undefined}
	/>
{/each}
{#each charts.scatterOf ? scatters : [] as scatter (scatter.key)}
	<ScatterChart
		points={scatter.points}
		series={scatter.series}
		title={scatter.title}
		xLabel={labelOf(scatter.x)}
		yLabel={labelOf(scatter.y)}
		quadrants={scatter.quadrants}
		split={scatter.split}
		formatX={scatter.formatX}
		formatY={scatter.formatY}
		yOptions={charts
			.plottable()
			.filter((c) => c !== scatter.x)
			.map((c) => ({ key: c, label: labelOf(c) }))}
		bind:y={
			() => scatter.y,
			(v) => (charts.scatterOf = { ...charts.scatterOf!, y: v as ColumnKey })
		}
		colorOptions={charts.colorColumns.map((c) => ({
			key: c,
			label: labelOf(c)
		}))}
		bind:color={
			() => scatter.color,
			(v) =>
				(charts.scatterOf = {
					...charts.scatterOf!,
					color: v as ColumnKey | undefined
				})
		}
		onclose={() => (charts.scatterOf = undefined)}
	/>
{/each}
{#if graph && charts.graphEnds}
	<GraphView
		{graph}
		title={charts.graphTitle(charts.graphEnds, !!graph.tree)}
		onclose={() => (charts.graphEnds = undefined)}
	/>
{/if}
