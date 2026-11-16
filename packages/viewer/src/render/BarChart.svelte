<script lang="ts">
	import { tooltip } from './tooltip';
	import type { Stack } from '@arbitrary-ui/core/infer/bars';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		labelStride,
		percentScale,
		PointerTip,
		seriesFill,
		share
	} from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import './palette.css';
	import { csvItem, stackRows } from './csv-item';
	import PointerMenu from './PointerMenu.svelte';

	let {
		stack,
		title,
		format,
		vertical = false
	}: {
		/** One series draws plain bars (negatives allowed); more stack, in series order. */
		stack: Stack;
		title: string;
		format: (n: number) => string;
		/** Columns over time instead of bars across categories. */
		vertical?: boolean;
	} = $props();

	/** Beyond this the bars get too thin to point at; the table has the rest. */
	const LIMIT = $derived(vertical ? 60 : 40);
	const bars = $derived(stack.bars.slice(0, LIMIT));
	const more = $derived(stack.bars.length - bars.length);
	const stacked = $derived(stack.series.length > 1);

	const { lo, hi, at, span } = $derived(
		percentScale(
			Math.min(0, ...bars.map((b) => b.total)),
			Math.max(0, ...bars.map((b) => b.total))
		)
	);

	const fill = (j: number) => seriesFill(j, stack.series.length, stack.other);

	/** Label, bar track, value. */
	const HORIZONTAL_GRID =
		'minmax(0, max-content) minmax(8rem, 1fr) max-content';

	/** The row of labels under columns, its width, and its widest label as drawn. */
	let labelRow = $state<HTMLElement>();
	let rowWidth = $state(0);
	const widest = $derived.by(() => {
		if (!labelRow) return 0;
		const ctx = document.createElement('canvas').getContext('2d');
		if (!ctx) return 0;
		ctx.font = getComputedStyle(labelRow).font;
		return Math.max(...bars.map((b) => ctx.measureText(b.label).width));
	});
	/** Labels under columns thin out so they don't run into each other: every one that fits, with a gap. */
	const every = $derived.by(() => {
		if (!vertical) return 1;
		if (!rowWidth || !widest) return Math.ceil(bars.length / 12);
		return labelStride(rowWidth / bars.length, widest + 8);
	});

	const tip = new PointerTip<{ bar: number; series: number }>();

	/** Its values as CSV: a line a group, a column a series. */
	const csvRows = () => stackRows(stack);
</script>

<PointerMenu
	for={tip.box}
	items={() => [csvItem(title, csvRows)]}
/>

{#snippet segments(b: (typeof bars)[number], i: number)}
	{#each b.values as v, j (j)}
		{#if v !== 0}
			<span
				class="seg"
				class:dim={tip.active !== undefined
					&& (tip.active.bar !== i || (stacked && tip.active.series !== j))}
				style:flex-grow={Math.abs(v)}
				style:background={fill(j)}
				role="presentation"
				{...tip.on({ bar: i, series: j })}
			></span>
		{/if}
	{/each}
{/snippet}

<figure
	class="au-bars chart"
	bind:this={tip.box}
	aria-label="{title}: {bars
		.map((b) => `${b.label} ${format(b.total)}`)
		.join(', ')}"
>
	<figcaption class="caption">
		<span class="chart-title">{title}</span>
		{#if stacked}
			<ul class="legend">
				{#each stack.series as s, j (s.key)}
					<li class="legend-item">
						<span
							class="swatch"
							style:background={fill(j)}
						></span>
						<span class="series">{s.label}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</figcaption>

	{#if vertical}
		<div class="vertical">
			<div class="axis-label">{format(hi)}</div>
			<div
				class="columns"
				style:grid-template-columns="repeat({bars.length}, minmax(0, 1fr))"
			>
				{#each bars as b, i (i)}
					<div class="cell">
						<div
							class="column"
							class:below={b.total < 0}
							style:bottom="{at(Math.min(0, b.total))}%"
							style:height="{span(Math.abs(b.total))}%"
						>
							{@render segments(b, i)}
						</div>
					</div>
				{/each}
			</div>
			<div
				class="axis-label labels"
				style:grid-template-columns="repeat({bars.length}, minmax(0, 1fr))"
				bind:this={labelRow}
				bind:clientWidth={rowWidth}
			>
				{#each bars as b, i (i)}
					<span class="label">
						{i % every === 0 ? b.label : ''}
					</span>
				{/each}
			</div>
		</div>
	{:else}
		<div
			class="rows"
			style:grid-template-columns={HORIZONTAL_GRID}
		>
			{#each bars as b, i (i)}
				<span
					class="chart-row-label"
					use:tooltip={b.label}
				>
					{b.label}
				</span>
				<div class="track">
					{#if lo < 0}
						<span
							class="zero"
							style:left="{at(0)}%"
						></span>
					{/if}
					<div
						class="bar"
						class:below={b.total < 0}
						style:left="{at(Math.min(0, b.total))}%"
						style:width="{span(Math.abs(b.total))}%"
					>
						{@render segments(b, i)}
					</div>
				</div>
				<span class="chart-row-value">
					{format(b.total)}
				</span>
			{/each}
		</div>
	{/if}

	{#if more > 0 || stack.clipped}
		<p class="note">
			{#if more > 0}{t('chart.barsFirst', {
					shown: bars.length,
					total: stack.bars.length
				})}{/if}
			{#if stack.clipped}{t('chart.negativeLeftOut')}{/if}
		</p>
	{/if}

	{#if tip.active && tip.at}
		{@const active = tip.active}
		{@const b = bars[active.bar]}
		{@const v = b.values[active.series]}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 12}
		>
			<div class="tip-head">{b.label}</div>
			{#if stacked}
				<div class="tip-line tip-key">
					<span
						class="swatch"
						style:background={fill(active.series)}
					></span>
					{stack.series[active.series].label} · {format(v)} · {share(
						v,
						b.total
					)}
				</div>
				<div class="tip-note">
					{t('chart.total', { total: format(b.total) })}
				</div>
			{:else}
				<div class="tip-line">
					{format(v)}
				</div>
			{/if}
		</ChartTip>
	{/if}
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		.caption {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 0.25rem 1rem;
		}
		.vertical {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
		}
		.columns {
			display: grid;
			height: 12rem;
			align-items: stretch;
			gap: 0.125rem;
			border-bottom: 1px solid var(--color-line-strong);
		}
		.cell {
			position: relative;
		}
		.column {
			position: absolute;
			inset-inline: 0;
			display: flex;
			flex-direction: column-reverse;
			gap: 0.125rem;
			overflow: hidden;
			border-radius: var(--radius-sm) var(--radius-sm) 0 0;
			&.below {
				border-radius: 0 0 var(--radius-sm) var(--radius-sm);
			}
		}
		.labels {
			display: grid;
			gap: 0.125rem;
		}
		.label {
			overflow: visible;
			text-align: center;
			white-space: nowrap;
		}
		.rows {
			display: grid;
			align-items: center;
			gap: 0.25rem 0.75rem;
		}
		.track {
			position: relative;
			height: 1rem;
		}
		.zero {
			position: absolute;
			inset-block: 0;
			width: 1px;
			background-color: var(--color-line-strong);
		}
		.bar {
			position: absolute;
			inset-block: 0;
			display: flex;
			gap: 0.125rem;
			overflow: hidden;
			border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
			&.below {
				border-radius: var(--radius-sm) 0 0 var(--radius-sm);
			}
		}
		.note {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.seg {
			min-width: 0;
			min-height: 0;
			flex-basis: 0;
			transition: opacity 120ms;
		}
		.seg.dim {
			opacity: 0.35;
		}
		.series {
			color: var(--color-ink-soft);
		}
	}
</style>
