<svelte:options namespace="svg" />

<script lang="ts">
	import { ROW, rowY, type ChartRows } from './chart-rows.svelte';
	import { tooltip } from '../tooltip.svelte.ts';

	/** Writes a row chart's words: each row's name, cut to fit with its whole in a tooltip, and its figure. */
	let {
		layout,
		rows,
		mid = (i) => rowY(i) + ROW / 2
	}: {
		layout: ChartRows;
		rows: { name: string; value: string }[];
		/** Gives where row `i`'s words sit, down the chart: the middle of its row. */
		mid?: (i: number) => number;
	} = $props();
</script>

<text
	class="row-name probe"
	bind:this={layout.probe}
	aria-hidden="true"
>
	0
</text>
{#each rows as row, i (i)}
	<text
		class="row-name"
		x="0"
		y={mid(i)}
		{@attach tooltip(() =>
			layout.fit(row.name) === row.name ? undefined : row.name
		)}
	>
		{layout.fit(row.name)}
	</text>
{/each}
<g bind:this={layout.values}>
	{#each rows as row, i (i)}
		<text
			class="row-value"
			x={layout.width}
			y={mid(i)}
			text-anchor="end"
		>
			{row.value}
		</text>
	{/each}
</g>

<style>
	@layer reset, base, components;
	@layer components {
		text {
			dominant-baseline: central;
			fill: var(--color-ink-soft);
			font-size: var(--text-xs);
		}
		.row-value {
			font-variant-numeric: tabular-nums;
		}
		.probe {
			visibility: hidden;
		}
	}
</style>
