<script lang="ts">
	import ScatterChart from '@arbitrary-ui/viewer/render/charts/ScatterChart.svelte';
	import { codeToggle } from './code-toggle.svelte';
	import { t } from './i18n/index';
	import type { Described } from './source-lines';
	import type { Quadrant } from './quadrant';

	/**
	 * Draws a Mermaid quadrant chart as the viewer's own: its points named beside them, the square plot
	 * split at the middle of its 0–1 axes, the quarters named, each axis's ends under its halves and
	 * no numbers, as Mermaid draws it. The right-click menu (picture, CSV) has "Show the code" added.
	 */
	let { chart, described }: { chart: Quadrant; described?: Described } =
		$props();

	let box = $state<HTMLElement>();
	const showCode = codeToggle(() => box);

	const points = $derived(
		chart.points.map((p) => ({
			x: p.x,
			y: p.y,
			series: 0,
			label: p.label
		}))
	);
	/** Names the quarters where the code does, else draws them unnamed. */
	const quadrants = $derived(
		chart.quadrants.some(Boolean) ? chart.quadrants : (true as const)
	);
	/** Writes a position on the axis as the code does: 0.3, not 0.300. */
	const format = (n: number) => String(Number(n.toFixed(2)));
</script>

<div bind:this={box}>
	<ScatterChart
		{points}
		series={[]}
		title={chart.title || t('diagrams.quadrantChart')}
		xLabel={chart.x.join(' – ')}
		yLabel={chart.y.join(' – ')}
		formatX={format}
		formatY={format}
		{quadrants}
		ends={{ x: chart.x, y: chart.y }}
		numbered={false}
		menu={() => [showCode()]}
		{described}
	/>
</div>
