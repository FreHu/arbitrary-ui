<script lang="ts">
	import { tooltip } from '../tooltip.svelte.ts';
	import { SPARK_H, SPARK_W, sparkline } from './sparkline';
	import '../palette.css';

	let {
		values,
		format,
		last = true
	}: {
		values: number[];
		format: (n: number) => string;
		/** Shows the latest value beside the line, as in a table cell. */
		last?: boolean;
	} = $props();

	const shape = $derived(sparkline(values, format));
	const { points, end, listed } = $derived(shape);
</script>

<span
	class="au-sparkline sparkline"
	{@attach tooltip(() => listed)}
>
	<svg
		width={SPARK_W}
		height={SPARK_H}
		role="img"
		aria-label={shape.label}
	>
		<polyline
			{points}
			fill="none"
			stroke="var(--cat-1)"
			stroke-width="1.5"
			stroke-linejoin="round"
			stroke-linecap="round"
		/>
		<circle
			cx={end[0]}
			cy={end[1]}
			r="2"
			fill="var(--cat-1)"
		/>
	</svg>
	{#if last}
		<span class="last">{shape.lastText}</span>
	{/if}
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.sparkline {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			white-space: nowrap;
		}
		svg {
			flex-shrink: 0;
			overflow: visible;
		}
		.last {
			font-variant-numeric: tabular-nums;
		}
	}
</style>
