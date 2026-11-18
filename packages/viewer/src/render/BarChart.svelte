<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/bars';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		ChartRows,
		ROW,
		ROW_GAP,
		rowY,
		textWidth
	} from './chart-rows.svelte';
	import ChartRowText from './ChartRowText.svelte';
	import {
		labelStride,
		percentScale,
		PointerTip,
		seriesFill,
		share
	} from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import './palette.css';
	import { stackRows } from './csv-item';
	import ChartMenu from './ChartMenu.svelte';
	import type { MenuItem } from './menu';

	let {
		stack,
		title,
		format,
		vertical = false,
		menu
	}: {
		/** One series draws plain bars (negatives allowed); more stack, in series order. */
		stack: Stack;
		title: string;
		format: (n: number) => string;
		/** Columns over time instead of bars across categories. */
		vertical?: boolean;
		/** The caller's own lines, above the right-click menu's picture and CSV. */
		menu?: () => MenuItem[];
	} = $props();

	const uid = $props.id();

	/** Beyond this the bars get too thin to point at; the table has the rest. */
	const LIMIT = $derived(vertical ? 60 : 40);
	const bars = $derived(stack.bars.slice(0, LIMIT));
	const more = $derived(stack.bars.length - bars.length);
	const stacked = $derived(stack.series.length > 1);

	const { lo, at, span, hi } = $derived(
		percentScale(
			Math.min(0, ...bars.map((b) => b.total)),
			Math.max(0, ...bars.map((b) => b.total))
		)
	);

	const fill = (j: number) => seriesFill(j, stack.series.length, stack.other);

	/** The room between a bar's parts, its rounded end. */
	const PART_GAP = 2;
	const RADIUS = 4;
	/** Columns' height, the line above them for the top value, the line under them for labels. */
	const PLOT = 192;
	const TOP = 16;
	const BOTTOM = 18;

	// Bars across: the label, the track, the value.
	const rows = new ChartRows(() => bars.map((b) => b.label));
	const width = $derived(rows.width);

	/** Hidden text in the axis' style, to measure the labels under columns against. */
	let axisText = $state<HTMLElement>();
	const axisWidth = $derived(textWidth(axisText));

	// Columns over time: a slot each, labels under them.
	const slot = $derived((width + PART_GAP) / Math.max(1, bars.length));
	const columnW = $derived(Math.max(1, slot - PART_GAP));
	/** Labels under columns thin out so they don't run into each other: every one that fits, with a gap. */
	const every = $derived(
		vertical
			? labelStride(slot, Math.max(...bars.map((b) => axisWidth(b.label))) + 8)
			: 1
	);
	const columnY = (percent: number) => TOP + PLOT * (1 - percent / 100);

	const height = $derived(
		vertical ? TOP + PLOT + BOTTOM : rowY(bars.length) - ROW_GAP
	);

	/**
	 * A bar's parts along its length from where it starts, each sized by its value, gaps between:
	 * `[offset, length]` for each part that isn't zero, under its series' index.
	 */
	function parts(values: number[], length: number) {
		const shown = values
			.map((v, j) => ({ v: Math.abs(v), j }))
			.filter((p) => p.v !== 0);
		const sum = shown.reduce((n, p) => n + p.v, 0) || 1;
		const room = Math.max(0, length - PART_GAP * (shown.length - 1));
		let offset = 0;
		return shown.map((p) => {
			const size = (room * p.v) / sum;
			const part = {
				j: p.j,
				offset,
				size
			};
			offset += size + PART_GAP;
			return part;
		});
	}

	/** A bar's box, along the value axis and across it, and its parts. */
	const boxes = $derived(
		bars.map((b, i) => {
			const start = at(Math.min(0, b.total));
			const length = span(Math.abs(b.total));
			if (vertical) {
				const h = (PLOT * length) / 100;
				const y = columnY(start) - h;
				return {
					x: i * slot,
					y,
					w: columnW,
					h,
					// The end away from zero is rounded: above it for a positive one, below for a negative.
					clip:
						b.total < 0
							? {
									x: i * slot,
									y: y - RADIUS,
									w: columnW,
									h: h + RADIUS
								}
							: {
									x: i * slot,
									y,
									w: columnW,
									h: h + RADIUS
								},
					parts: parts(b.values, h).map((p) => ({
						j: p.j,
						x: i * slot,
						y: y + h - p.offset - p.size,
						w: columnW,
						h: p.size
					}))
				};
			}
			const x = rows.x(start);
			const w = (rows.trackW * length) / 100;
			const y = rowY(i);
			return {
				x,
				y,
				w,
				h: ROW,
				clip:
					b.total < 0
						? {
								x,
								y,
								w: w + RADIUS,
								h: ROW
							}
						: {
								x: x - RADIUS,
								y,
								w: w + RADIUS,
								h: ROW
							},
				parts: parts(b.values, w).map((p) => ({
					j: p.j,
					x: x + p.offset,
					y,
					w: p.size,
					h: ROW
				}))
			};
		})
	);

	const tip = new PointerTip<{ bar: number; series: number }>();
	const dim = (i: number, j: number) =>
		tip.active !== undefined
		&& (tip.active.bar !== i || (stacked && tip.active.series !== j));

	/** Its values as CSV: a line a group, a column a series. */
	const csvRows = () => stackRows(stack);
</script>

<ChartMenu
	for={tip.box}
	{title}
	rows={csvRows}
	items={menu}
/>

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

	<span
		class="probe axis-label"
		bind:this={axisText}
		aria-hidden="true">0</span
	>

	<div
		class="plot"
		bind:clientWidth={rows.width}
	>
		{#if width > 0}
			<svg
				{width}
				{height}
				viewBox="0 0 {width} {height}"
				aria-hidden="true"
			>
				<defs>
					{#each boxes as box, i (i)}
						<clipPath id="{uid}-bar-{i}">
							<rect
								x={box.clip.x}
								y={box.clip.y}
								width={Math.max(0, box.clip.w)}
								height={Math.max(0, box.clip.h)}
								rx={RADIUS}
							/>
						</clipPath>
					{/each}
				</defs>
				{#if vertical}
					<text
						class="axis"
						x="0"
						y={TOP - 6}>{format(hi)}</text
					>
					<line
						class="baseline"
						x1="0"
						x2={width}
						y1={TOP + PLOT}
						y2={TOP + PLOT}
					/>
					<g class="labels">
						{#each bars as b, i (i)}
							{#if i % every === 0}
								<text
									class="axis"
									x={i * slot + columnW / 2}
									y={TOP + PLOT + 13}
									text-anchor="middle">{b.label}</text
								>
							{/if}
						{/each}
					</g>
				{:else}
					<ChartRowText
						layout={rows}
						rows={bars.map((b) => ({ name: b.label, value: format(b.total) }))}
					/>
					{#if lo < 0}
						<line
							class="baseline"
							x1={rows.x(at(0))}
							x2={rows.x(at(0))}
							y1="0"
							y2={height}
						/>
					{/if}
				{/if}
				{#each boxes as box, i (i)}
					<g clip-path="url(#{uid}-bar-{i})">
						{#each box.parts as p (p.j)}
							<rect
								class="seg"
								class:dim={dim(i, p.j)}
								x={p.x}
								y={p.y}
								width={Math.max(0, p.w)}
								height={Math.max(0, p.h)}
								fill={fill(p.j)}
								role="presentation"
								{...tip.on({ bar: i, series: p.j })}
							/>
						{/each}
					</g>
				{/each}
			</svg>
		{/if}
	</div>

	{#if more > 0 || stack.clipped || stack.notAmounts}
		<p class="note">
			{#if more > 0}{t('chart.barsFirst', {
					shown: bars.length,
					total: stack.bars.length
				})}{/if}
			{#if stack.clipped}{t('chart.negativeLeftOut')}{/if}
			{#if stack.notAmounts}{t('chart.notAmountsLeftOut')}{/if}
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
		.probe {
			position: absolute;
			visibility: hidden;
			pointer-events: none;
		}
		svg {
			display: block;
			overflow: visible;
		}
		.axis {
			fill: var(--color-muted);
			font-size: 10px;
			font-variant-numeric: tabular-nums;
		}
		.baseline {
			stroke: var(--color-line-strong);
			stroke-width: 1;
		}
		.note {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.seg {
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
