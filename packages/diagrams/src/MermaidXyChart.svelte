<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/bars';
	import BarChart from '@arbitrary-ui/viewer/render/BarChart.svelte';
	import { countFormatter } from '@arbitrary-ui/viewer/render/context';
	import LineChart from '@arbitrary-ui/viewer/render/LineChart.svelte';
	import { codeToggle } from './code-toggle.svelte';
	import { t } from './i18n/index';
	import type { XyChart, XySeries } from './xychart';

	/**
	 * A Mermaid XY chart as the viewer's own charts: each bar series its own bar chart (the viewer's
	 * would stack several, adding them up), the lines together in one line chart. Their right-click
	 * menu (picture, CSV) has "Show the code" added.
	 */
	let { chart }: { chart: XyChart } = $props();

	let box = $state<HTMLElement>();
	const showCode = codeToggle(() => box);
	const format = countFormatter();
	const menu = () => [showCode()];

	const title = $derived(chart.title || t('diagrams.xyChart'));
	const bars = $derived(chart.series.filter((s) => s.kind === 'bar'));
	const lines = $derived(chart.series.filter((s) => s.kind === 'line'));

	/** A series' name: its own, the y axis' when it's alone in its chart, else its place. */
	const nameOf = (s: XySeries, alone: boolean) =>
		s.name
		|| (alone && chart.y.title)
		|| t('diagrams.series', { n: chart.series.indexOf(s) + 1 });

	function stackOf(series: XySeries[]): Stack {
		return {
			series: series.map((s, j) => ({
				key: String(j),
				label: nameOf(s, series.length === 1)
			})),
			bars: chart.x.labels.map((label, i) => {
				const values = series.map((s) => s.values[i]);
				return {
					label,
					values,
					total: values.reduce((a, b) => a + b, 0)
				};
			}),
			other: false,
			clipped: false,
			notAmounts: false
		};
	}

	/** A bar chart's title: the chart's, with the series' name when it has one. */
	const barTitle = (s: XySeries) =>
		s.name && chart.title ? `${chart.title} · ${s.name}` : s.name || title;
</script>

<div
	class="au-xychart"
	bind:this={box}
>
	{#each bars as s, i (i)}
		<BarChart
			stack={stackOf([s])}
			title={barTitle(s)}
			{format}
			vertical={!chart.horizontal}
			{menu}
		/>
	{/each}
	{#if lines.length}
		<LineChart
			stack={stackOf(lines)}
			{title}
			{format}
			{menu}
		/>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.au-xychart {
			display: flex;
			flex-direction: column;
			gap: 1.5rem;
		}
	}
</style>
