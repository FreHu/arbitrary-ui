<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/bars';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip, percentScale, seriesFill } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { clampIndex } from './clamp';
	import './palette.css';
	import { stackRows } from './csv-item';
	import ChartMenu from './ChartMenu.svelte';
	import type { MenuItem } from './menu';

	let {
		stack,
		title,
		format,
		menu
	}: {
		/** Holds periods in time order; a line per series, not stacked. */
		stack: Stack;
		title: string;
		format: (n: number) => string;
		/** Adds the caller's own lines above the right-click menu's picture and CSV. */
		menu?: () => MenuItem[];
	} = $props();

	const points = $derived(stack.bars);
	const all = $derived(points.flatMap((p) => p.values));
	const { lo, hi, at } = $derived(
		percentScale(Math.min(0, ...all), Math.max(0, ...all))
	);
	/** Gives position in percent of the plot: x by period, y by value from the bottom. */
	const x = (i: number) =>
		points.length > 1 ? (i / (points.length - 1)) * 100 : 50;
	const y = (v: number) => 100 - at(v);
	const line = (j: number) =>
		points.map((p, i) => `${x(i)},${y(p.values[j] ?? 0)}`).join(' ');
	const colour = (j: number) => seriesFill(j, stack.series.length, stack.other);
	const several = $derived(stack.series.length > 1);

	/** Labels under the plot thin out so they don't run into each other. */
	const every = $derived(Math.ceil(points.length / 8));

	/** Tracks the period under the pointer, and where the pointer is in the plot. */
	const tip = new PointerTip<number>();
	const periodAt = (e: PointerEvent) => {
		const r = tip.box!.getBoundingClientRect();
		const i = Math.round(
			((e.clientX - r.left) / r.width) * (points.length - 1)
		);
		return clampIndex(i, points.length);
	};
	const on = (e: PointerEvent) => tip.on(periodAt(e));
	const active = $derived(tip.active);

	let figure = $state<HTMLElement>();
	/** Turns its values into CSV: a line a period, a column a series. */
	const csvRows = () => stackRows(stack);
</script>

<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
	items={menu}
/>

<figure
	bind:this={figure}
	class="au-line chart"
	aria-label={t('chart.lineLabel', {
		title,
		from: points[0]?.label ?? '',
		to: points.at(-1)?.label ?? ''
	})}
>
	<figcaption class="caption">
		<span class="chart-title">{title}</span>
		{#if several}
			<ul class="legend">
				{#each stack.series as s, j (s.key)}
					<li class="legend-item">
						<span
							class="swatch line"
							style:background={colour(j)}
						></span>
						<span class="series">{s.label}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</figcaption>

	<div class="body">
		<div class="axis-label">{format(hi)}</div>
		<div
			bind:this={tip.box}
			class="plot"
			role="presentation"
			onpointermove={(e) => points.length && on(e).onpointermove(e)}
			onpointerdown={(e) => points.length && on(e).onpointerdown(e)}
			onpointerleave={(e) => points.length && on(e).onpointerleave(e)}
		>
			<svg
				class="lines"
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
						class="zero"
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
					class="cursor"
					style:left="{x(active)}%"
				></span>
				{#each p.values as v, j (j)}
					<span
						class="point"
						style:left="{x(active)}%"
						style:top="{y(v)}%"
						style:background={colour(j)}
					></span>
				{/each}
			{/if}
		</div>
		<div class="axis-label labels">
			{#each points as p, i (i)}
				{#if i % every === 0}
					<!-- Centred under its point, except the first, which would hang off the left edge. -->
					<span
						class="label"
						class:centred={i !== 0}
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
			<div class="tip-head">{p.label}</div>
			{#each stack.series as s, j (s.key)}
				<div class="tip-line tip-key">
					{#if several}
						<span
							class="swatch dot"
							style:background={colour(j)}
						></span>
					{/if}
					<span>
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
	@layer reset, base, components;
	@layer components {
		.caption {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 0.25rem 1rem;
		}
		.series {
			color: var(--color-ink-soft);
		}
		.body {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
		}
		.plot {
			position: relative;
			height: 12rem;
			border-bottom: 1px solid var(--color-line-strong);
		}
		.lines {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			overflow: visible;
		}
		.zero {
			stroke: var(--color-line-strong);
		}
		polyline {
			transition: opacity 120ms;
		}
		polyline.dim {
			opacity: 0.75;
		}
		.cursor {
			position: absolute;
			inset-block: 0;
			width: 1px;
			background-color: color-mix(
				in oklab,
				var(--color-neutral-400) 60%,
				transparent
			);
			pointer-events: none;
		}
		.point {
			position: absolute;
			width: 0.5rem;
			height: 0.5rem;
			translate: -50% -50%;
			border-radius: 9999px;
			box-shadow: 0 0 0 2px var(--color-surface);
			pointer-events: none;
		}
		.labels {
			position: relative;
			height: 0.75rem;
		}
		.label {
			position: absolute;
			white-space: nowrap;
			&.centred {
				translate: -50%;
			}
		}
	}
</style>
