<script lang="ts">
	import { axis } from '@arbitrary-ui/core/infer/scatter';
	import type { Spread } from '@arbitrary-ui/core/infer/spread';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { countFormatter } from './context';
	import './palette.css';

	let {
		groups,
		title,
		format
	}: {
		groups: { label: string; spread: Spread }[];
		title: string;
		format: (n: number) => string;
	} = $props();

	const count = countFormatter();

	/** Beyond this the rows get too thin to compare; the table has the rest. */
	const LIMIT = 40;
	const shown = $derived(groups.slice(0, LIMIT));
	const more = $derived(groups.length - shown.length);

	/**
	 * The scale spans the whiskers and a little more: one parcel stuck for weeks would otherwise
	 * squash every box into a sliver. Outliers past it sit at the edge as an arrow.
	 */
	const lows = $derived(Math.min(...shown.map((g) => g.spread.low)));
	const highs = $derived(Math.max(...shown.map((g) => g.spread.high)));
	const pad = $derived((highs - lows) * 0.15);
	/** Rounded out to round numbers, so the scale's ends read as such. */
	const scale = $derived(
		axis(
			Math.max(Math.min(...shown.map((g) => g.spread.min)), lows - pad),
			Math.min(Math.max(...shown.map((g) => g.spread.max)), highs + pad)
		)
	);
	const lo = $derived(scale.min);
	const hi = $derived(scale.max);
	const range = $derived(hi - lo || 1);
	const at = (n: number) => ((n - lo) / range) * 100;

	/** Label, track, median. */
	const GRID = 'minmax(0, max-content) minmax(8rem, 1fr) max-content';

	const tip = new PointerTip<number>();
</script>

<figure
	class="au-spread relative flex max-w-3xl min-w-0 flex-col gap-2 text-sm"
	bind:this={tip.box}
	aria-label="{title}: {shown
		.map((g) => `${g.label} ${format(g.spread.median)}`)
		.join(', ')}"
>
	<figcaption class="flex flex-wrap items-baseline gap-x-3 text-xs">
		<span class="font-medium text-muted">{title}</span>
		<span class="text-muted">{t('chart.spreadKey')}</span>
	</figcaption>
	<div
		class="grid items-center gap-x-3 gap-y-1"
		style:grid-template-columns={GRID}
	>
		{#each shown as g, i (i)}
			{@const s = g.spread}
			<span
				class="truncate text-xs text-ink-soft"
				title={g.label}
			>
				{g.label}
			</span>
			<div
				class="relative h-4"
				class:dim={tip.active !== undefined && tip.active !== i}
				role="presentation"
				{...tip.on(i)}
			>
				<!-- A whisker each side of the box of the middle half, its median a bar across. -->
				{#each [[s.low, s.q1], [s.q3, s.high]] as [from, to], k (k)}
					<span
						class="absolute top-1/2 h-px bg-neutral-400 dark:bg-neutral-500"
						style:left="{at(from)}%"
						style:width="{at(to) - at(from)}%"
					></span>
				{/each}
				<span
					class="absolute inset-y-0.5 rounded-sm border border-(--cat-1) bg-(--cat-1)/45"
					style:left="{at(s.q1)}%"
					style:width="max(2px, {at(s.q3) - at(s.q1)}%)"
				></span>
				<span
					class="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-(--cat-1)"
					style:left="{at(s.median)}%"
				></span>
				{#each s.outliers.filter((o) => o >= lo && o <= hi) as o, k (k)}
					<span
						class="absolute top-1/2 size-1.5 -translate-1/2 rounded-full border border-neutral-500 dark:border-neutral-400"
						style:left="{at(o)}%"
					></span>
				{/each}
				{#if s.outliers.some((o) => o > hi)}
					<span
						class="absolute top-1/2 right-0 translate-x-full -translate-y-1/2 pl-0.5 text-[10px] leading-none text-muted"
						aria-hidden="true"
					>
						›
					</span>
				{/if}
				{#if s.outliers.some((o) => o < lo)}
					<span
						class="absolute top-1/2 left-0 -translate-x-full -translate-y-1/2 pr-0.5 text-[10px] leading-none text-muted"
						aria-hidden="true"
					>
						‹
					</span>
				{/if}
			</div>
			<span class="text-right text-xs text-ink-soft tabular-nums">
				{format(s.median)}
			</span>
		{/each}
		<!-- The scale's ends, under the tracks. -->
		<span></span>
		<div class="flex justify-between text-[10px] text-muted tabular-nums">
			<span>{format(lo)}</span>
			<span>{format(hi)}</span>
		</div>
		<span></span>
	</div>
	{#if more > 0}
		<p class="text-xs text-muted">
			{t('chart.barsFirst', { shown: shown.length, total: groups.length })}
		</p>
	{/if}
	{#if tip.active !== undefined && tip.at}
		{@const g = shown[tip.active]}
		{@const s = g.spread}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 12}
		>
			<div class="font-medium text-ink">{g.label}</div>
			<div class="text-ink-soft tabular-nums">
				{t('chart.spreadMedian', { median: format(s.median) })}
			</div>
			<div class="text-ink-soft tabular-nums">
				{t('chart.spreadMiddle', { q1: format(s.q1), q3: format(s.q3) })}
			</div>
			<div class="text-ink-soft tabular-nums">
				{t('chart.spreadRange', { min: format(s.min), max: format(s.max) })}
			</div>
			<div class="text-muted tabular-nums">
				{t('chart.values', {
					count: s.count,
					n: count(s.count)
				})}{#if s.outliers.length}
					· {t('chart.outliers', { count: s.outliers.length })}{/if}
			</div>
		</ChartTip>
	{/if}
</figure>

<style>
	.dim {
		opacity: 0.4;
		transition: opacity 120ms;
	}
</style>
