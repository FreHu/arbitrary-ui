<script lang="ts">
	/** Holds one legend row: the series' colour as a CSS value, its name, and what it counts. */
	export type LegendItem = {
		label: string;
		colour: string;
		/** Draws the swatch as a square (default), a dot for points, or a stroke for lines. */
		shape?: 'dot' | 'line';
		count?: string;
	};

	/**
	 * Lists what each colour of a chart stands for, a swatch then its name. `chart-image.ts` reads the
	 * `.legend-item` and `.swatch` classes to draw the legend into an exported picture. `below` sets it
	 * under a plot in the quiet text colour.
	 */
	let { items, below = false }: { items: LegendItem[]; below?: boolean } =
		$props();
</script>

<ul
	class="legend"
	class:below
>
	{#each items as item, i (i)}
		<li class="legend-item">
			<span
				class={['swatch', item.shape]}
				style:background={item.colour}
			></span>
			<span class="series">{item.label}</span>
			{#if item.count !== undefined}
				<span class="count">{item.count}</span>
			{/if}
		</li>
	{/each}
</ul>

<style>
	@layer reset, base, components;
	@layer components {
		.series {
			color: var(--color-ink-soft);
		}
		.below {
			max-width: 48rem;
			margin-top: 0.5rem;
			color: var(--color-muted);
			.series {
				color: inherit;
			}
		}
		.count {
			font-variant-numeric: tabular-nums;
		}
	}
</style>
