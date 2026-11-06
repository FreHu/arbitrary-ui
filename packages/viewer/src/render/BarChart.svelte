<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/bars';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip, seriesFill, share } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import './palette.css';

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

	const lo = $derived(Math.min(0, ...bars.map((b) => b.total)));
	const hi = $derived(Math.max(0, ...bars.map((b) => b.total)));
	const range = $derived(hi - lo || 1);
	const at = (n: number) => ((n - lo) / range) * 100;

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
		return Math.max(1, Math.ceil((widest + 8) / (rowWidth / bars.length)));
	});

	const tip = new PointerTip<{ bar: number; series: number }>();
</script>

{#snippet segments(b: (typeof bars)[number], i: number)}
	{#each b.values as v, j (j)}
		{#if v !== 0}
			<span
				class="seg min-h-0 min-w-0"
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
	class="au-bars relative flex max-w-3xl min-w-0 flex-col gap-2 text-sm"
	bind:this={tip.box}
	aria-label="{title}: {bars
		.map((b) => `${b.label} ${format(b.total)}`)
		.join(', ')}"
>
	<figcaption class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
		<span class="text-xs font-medium text-muted">{title}</span>
		{#if stacked}
			<ul class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
				{#each stack.series as s, j (s.key)}
					<li class="flex items-center gap-1.5">
						<span
							class="size-2.5 shrink-0 rounded-sm"
							style:background={fill(j)}
						></span>
						<span class="text-ink-soft">{s.label}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</figcaption>

	{#if vertical}
		<div class="flex flex-col gap-1">
			<div class="text-[10px] text-muted tabular-nums">{format(hi)}</div>
			<div
				class="grid h-48 items-stretch gap-0.5 border-b border-line-strong"
				style:grid-template-columns="repeat({bars.length}, minmax(0, 1fr))"
			>
				{#each bars as b, i (i)}
					<div class="relative">
						<div
							class="absolute inset-x-0 flex flex-col-reverse gap-0.5 overflow-hidden {b.total
							< 0
								? 'rounded-b'
								: 'rounded-t'}"
							style:bottom="{at(Math.min(0, b.total))}%"
							style:height="{(Math.abs(b.total) / range) * 100}%"
						>
							{@render segments(b, i)}
						</div>
					</div>
				{/each}
			</div>
			<div
				class="grid gap-0.5 text-[10px] text-muted"
				style:grid-template-columns="repeat({bars.length}, minmax(0, 1fr))"
				bind:this={labelRow}
				bind:clientWidth={rowWidth}
			>
				{#each bars as b, i (i)}
					<span class="overflow-visible text-center whitespace-nowrap">
						{i % every === 0 ? b.label : ''}
					</span>
				{/each}
			</div>
		</div>
	{:else}
		<div
			class="grid items-center gap-x-3 gap-y-1"
			style:grid-template-columns={HORIZONTAL_GRID}
		>
			{#each bars as b, i (i)}
				<span
					class="truncate text-xs text-ink-soft"
					title={b.label}
				>
					{b.label}
				</span>
				<div class="relative h-4">
					{#if lo < 0}
						<span
							class="absolute inset-y-0 w-px bg-line-strong"
							style:left="{at(0)}%"
						></span>
					{/if}
					<div
						class="absolute inset-y-0 flex gap-0.5 overflow-hidden {b.total < 0
							? 'rounded-l'
							: 'rounded-r'}"
						style:left="{at(Math.min(0, b.total))}%"
						style:width="{(Math.abs(b.total) / range) * 100}%"
					>
						{@render segments(b, i)}
					</div>
				</div>
				<span class="text-right text-xs text-ink-soft tabular-nums">
					{format(b.total)}
				</span>
			{/each}
		</div>
	{/if}

	{#if more > 0 || stack.clipped}
		<p class="text-xs text-muted">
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
			<div class="font-medium text-ink">{b.label}</div>
			{#if stacked}
				<div class="flex items-center gap-1.5 text-ink-soft">
					<span
						class="size-2 rounded-sm"
						style:background={fill(active.series)}
					></span>
					{stack.series[active.series].label} · {format(v)} · {share(
						v,
						b.total
					)}
				</div>
				<div class="text-muted tabular-nums">
					{t('chart.total', { total: format(b.total) })}
				</div>
			{:else}
				<div class="text-ink-soft tabular-nums">
					{format(v)}
				</div>
			{/if}
		</ChartTip>
	{/if}
</figure>

<style>
	.seg {
		flex-basis: 0;
		transition: opacity 120ms;
	}
	.seg.dim {
		opacity: 0.35;
	}
</style>
