<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/shapes/bars';
	import BarChart from '@arbitrary-ui/viewer/render/charts/BarChart.svelte';
	import { countFormatter } from '@arbitrary-ui/viewer/render/context';
	import { codeToggle } from './code-toggle.svelte';
	import { t } from './i18n/index';
	import type { Described } from './source-lines';
	import type { XyChart, XySeries } from './xychart';

	/**
	 * Draws a Mermaid XY chart as the viewer's own bar chart: its bars side by side in each category, its
	 * lines over them on the same scale, with the axis titles and the y range. The right-click menu
	 * (image, CSV) has "Show the code" added.
	 */
	let { chart, described }: { chart: XyChart; described?: Described } =
		$props();

	let box = $state<HTMLElement>();
	const showCode = codeToggle(() => box);
	const format = countFormatter();
	const menu = () => [showCode()];

	const title = $derived(chart.title || t('diagrams.xyChart'));
	const bars = $derived(chart.series.filter((s) => s.kind === 'bar'));
	const lines = $derived(chart.series.filter((s) => s.kind === 'line'));

	/** Returns a series' name: its own, the y axis' when it's the only one, else its place. */
	const nameOf = (s: XySeries) =>
		s.name
		|| (chart.series.length === 1 && chart.y.title)
		|| t('diagrams.series', { n: chart.series.indexOf(s) + 1 });

	const stack = $derived<Stack>({
		series: bars.map((s, j) => ({ key: String(j), label: nameOf(s) })),
		bars: chart.x.labels.map((label, i) => {
			const values = bars.map((s) => s.values[i]);
			return {
				label,
				values,
				total: values.reduce((a, b) => a + b, 0)
			};
		}),
		other: false,
		notAmounts: false
	});
</script>

<div
	class="au-xychart"
	bind:this={box}
>
	<BarChart
		{stack}
		{title}
		{format}
		vertical={!chart.horizontal}
		grouped
		lines={lines.map((s) => ({ label: nameOf(s), values: s.values }))}
		categoryTitle={chart.x.title}
		valueTitle={chart.y.title}
		range={chart.y.range}
		{menu}
		{described}
		unshown={(shown, total) =>
			t('diagrams.xyFirst', {
				count: shown,
				shown: format(shown),
				total: format(total)
			})}
	/>
</div>
