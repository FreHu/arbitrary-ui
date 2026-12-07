<script
	lang="ts"
	module
>
	/** Sets the room between the labels and the plot, where `labelX` sits. */
	export const LABEL_GAP = 6;
	/**
	 * Gives the room left of a plot for labels `room` wide: the labels, `LABEL_GAP` to the plot, 4px
	 * to the chart's edge.
	 */
	export const axisRoom = (room: number) => Math.ceil(room) + LABEL_GAP + 4;
</script>

<script lang="ts">
	import { fonts } from './chart.svelte';
	import { widestText } from './chart-rows.svelte';

	/**
	 * Draws a chart's value axis inside its `<svg>`: for each tick a gridline across the plot and the
	 * tick's text, right-aligned against `labelX`. `size` sets the text's font size where it isn't
	 * the charts' usual 10px. Gives the widest label's width as `room`, for the chart to leave that
	 * much left of `labelX`.
	 */
	let {
		ticks,
		y,
		from,
		to,
		labelX,
		format,
		size,
		room = $bindable(0)
	}: {
		ticks: number[];
		/** Maps a tick's value to its vertical position. */
		y: (value: number) => number;
		/** Starts each gridline at this x. */
		from: number;
		/** Ends each gridline at this x. */
		to: number;
		labelX: number;
		format: (value: number) => string;
		size?: string;
		/** Holds the widest label's width, as drawn. */
		room?: number;
	} = $props();

	let labels = $state<SVGGElement>();
	// The labels don't move with the plot: measured once drawn, the chart's left edge settles.
	$effect(() => {
		void ticks.map(format);
		void size;
		void fonts.loaded;
		room = widestText(labels);
	});
</script>

{#each ticks as value (value)}
	<line
		x1={from}
		x2={to}
		y1={y(value)}
		y2={y(value)}
		class="gridline"
	/>
{/each}
<g bind:this={labels}>
	{#each ticks as value (value)}
		<text
			x={labelX}
			y={y(value)}
			dy="0.32em"
			text-anchor="end"
			class="axis tick"
			style:font-size={size}
		>
			{format(value)}
		</text>
	{/each}
</g>

<style>
	@layer reset, base, components;
	@layer components {
		.gridline {
			stroke: var(--color-line);
			stroke-width: 1;
		}
	}
</style>
