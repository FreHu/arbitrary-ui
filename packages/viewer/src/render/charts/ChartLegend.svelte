<script lang="ts">
	/** Holds one legend row: the series' color as a CSS value, its name, and what it counts. */
	export type LegendItem = {
		label: string;
		color: string;
		/** Draws the swatch as a square (default), a dot for points, or a stroke for lines. */
		shape?: 'dot' | 'line';
		count?: string;
		/** Adds what the name can't say, as its tooltip: the groups "Other" holds. */
		title?: string;
	};

	/**
	 * Lists what each color of a chart stands for, a swatch then its name. `chart-image.ts` reads the
	 * `.legend-item` and `.swatch` classes to draw the legend into an exported image. `below` sets it
	 * under a plot in the quiet text color.
	 */
	let { items, below = false }: { items: LegendItem[]; below?: boolean } =
		$props();
</script>

<ul
	class="legend"
	class:below
>
	{#each items as item, i (i)}
		<li
			class="legend-item"
			title={item.title}
		>
			<span
				class={['swatch', item.shape]}
				style:background={item.color}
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
