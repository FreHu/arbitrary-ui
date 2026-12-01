<script lang="ts">
	import PieChart from '@arbitrary-ui/viewer/render/charts/PieChart.svelte';
	import { foldSlices } from '@arbitrary-ui/viewer/render/charts/pie-slices';
	import { codeToggle } from './code-toggle.svelte';
	import { t } from './i18n/index';
	import type { Described } from './source-lines';
	import type { Pie } from './pie';

	/**
	 * Draws a Mermaid pie as the viewer's own pie chart: its colors, legend and tooltips, and its
	 * right-click menu (order, CSV), with "Show the code" added.
	 */
	let { pie, described }: { pie: Pie; described?: Described } = $props();

	let box = $state<HTMLElement>();
	const showCode = codeToggle(() => box);

	const slices = $derived(
		foldSlices(
			pie.slices.map((s) => ({
				label: s.label,
				value: s.value,
				display: s.written
			})),
			String
		)
	);
</script>

<div bind:this={box}>
	<PieChart
		{slices}
		title={pie.title || t('diagrams.pie')}
		menu={() => [showCode()]}
		{described}
	/>
</div>
