<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/bars';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip, percentScale, seriesFill } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import './palette.css';

	let {
		stack,
		title,
		format
	}: {
		/** Periods in time order; a line per series, not stacked. */
		stack: Stack;
		title: string;
		format: (n: number) => string;
	} = $props();

	const points = $derived(stack.bars);
	const all = $derived(points.flatMap((p) => p.values));
	const { lo, hi, at } = $derived(
		percentScale(Math.min(0, ...all), Math.max(0, ...all))
	);
	/** Position in percent of the plot: x by period, y by value from the bottom. */
	const x = (i: number) =>
		points.length > 1 ? (i / (points.length - 1)) * 100 : 50;
	const y = (v: number) => 100 - at(v);
	const line = (j: number) =>
		points.map((p, i) => `${x(i)},${y(p.values[j] ?? 0)}`).join(' ');
	const colour = (j: number) => seriesFill(j, stack.series.length, stack.other);
	const several = $derived(stack.series.length > 1);

	/** Labels under the plot thin out so they don't run into each other. */
	const every = $derived(Math.ceil(points.length / 8));

	/** The period under the pointer, and where the pointer is in the plot. */
	const tip = new PointerTip<number>();
	const periodAt = (e: PointerEvent) => {
		const r = tip.box!.getBoundingClientRect();
		const i = Math.round(
			((e.clientX - r.left) / r.width) * (points.length - 1)
		);
		return Math.max(0, Math.min(points.length - 1, i));
	};
	const on = (e: PointerEvent) => tip.on(periodAt(e));
	const active = $derived(tip.active);
</script>

<figure
	class="au-line relative flex max-w-3xl min-w-0 flex-col gap-2 text-sm"
	aria-label={t('chart.lineLabel', {
		title,
		from: points[0]?.label ?? '',
		to: points.at(-1)?.label ?? ''
	})}
>
	<figcaption class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
		<span class="text-xs font-medium text-muted">{title}</span>
		{#if several}
			<ul class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
				{#each stack.series as s, j (s.key)}
					<li class="flex items-center gap-1.5">
						<span
							class="h-0.5 w-3 shrink-0 rounded-full"
							style:background={colour(j)}
						></span>
						<span class="text-ink-soft">{s.label}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</figcaption>

	<div class="flex flex-col gap-1">
		<div class="text-[10px] text-muted tabular-nums">{format(hi)}</div>
		<div
			bind:this={tip.box}
			class="relative h-48 border-b border-line-strong"
			role="presentation"
			onpointermove={(e) => points.length && on(e).onpointermove(e)}
			onpointerdown={(e) => points.length && on(e).onpointerdown(e)}
			onpointerleave={(e) => points.length && on(e).onpointerleave(e)}
		>
			<svg
				class="absolute inset-0 size-full overflow-visible"
				viewBox="0 0 100 100"
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				{#if lo < 0}
					<line
						x1="0"
						x2="100"
						y1={y(0)}
						y2={y(0)}
						class="stroke-line-strong"
						vector-effect="non-scaling-stroke"
					/>
				{/if}
				{#each stack.series as s, j (s.key)}
					<polyline
						points={line(j)}
						fill="none"
						stroke={colour(j)}
						stroke-width="2"
						stroke-linejoin="round"
						stroke-linecap="round"
						vector-effect="non-scaling-stroke"
						class:dim={active !== undefined && several}
					/>
				{/each}
			</svg>
			{#if active !== undefined}
				{@const p = points[active]}
				<span
					class="pointer-events-none absolute inset-y-0 w-px bg-neutral-400/60"
					style:left="{x(active)}%"
				></span>
				{#each p.values as v, j (j)}
					<span
						class="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
						style:left="{x(active)}%"
						style:top="{y(v)}%"
						style:background={colour(j)}
					></span>
				{/each}
			{/if}
		</div>
		<div class="relative h-3 text-[10px] text-muted">
			{#each points as p, i (i)}
				{#if i % every === 0}
					<!-- Centred under its point, except the first, which would hang off the left edge. -->
					<span
						class="absolute whitespace-nowrap {i === 0
							? ''
							: '-translate-x-1/2'}"
						style:left="{x(i)}%"
					>
						{p.label}
					</span>
				{/if}
			{/each}
		</div>
	</div>

	{#if active !== undefined && tip.at}
		{@const p = points[active]}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 24}
		>
			<div class="font-medium text-ink">{p.label}</div>
			{#each stack.series as s, j (s.key)}
				<div class="flex items-center gap-1.5 text-ink-soft">
					{#if several}
						<span
							class="size-2 rounded-full"
							style:background={colour(j)}
						></span>
					{/if}
					<span class="tabular-nums">
						{several
							? `${s.label} · ${format(p.values[j] ?? 0)}`
							: format(p.values[j] ?? 0)}
					</span>
				</div>
			{/each}
		</ChartTip>
	{/if}
</figure>

<style>
	polyline {
		transition: opacity 120ms;
	}
	polyline.dim {
		opacity: 0.75;
	}
</style>
