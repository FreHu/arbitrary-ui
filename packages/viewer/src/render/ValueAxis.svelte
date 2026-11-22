<script lang="ts">
	/**
	 * Draws a chart's value axis inside its `<svg>`: for each tick a gridline across the plot and the
	 * tick's text, right-aligned against `labelX`. `grid` off draws the text alone; `size` sets the
	 * text's font size where it isn't the charts' usual 10px.
	 */
	let {
		ticks,
		y,
		from,
		to,
		labelX,
		format,
		grid = true,
		size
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
		grid?: boolean;
		size?: string;
	} = $props();
</script>

{#each ticks as value (value)}
	{#if grid}
		<line
			x1={from}
			x2={to}
			y1={y(value)}
			y2={y(value)}
			class="gridline"
		/>
	{/if}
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

<style>
	@layer reset, base, components;
	@layer components {
		.gridline {
			stroke: var(--color-line);
			stroke-width: 1;
		}
	}
</style>
