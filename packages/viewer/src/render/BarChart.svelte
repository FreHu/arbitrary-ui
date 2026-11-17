<script lang="ts">
	import { tooltip } from './tooltip';
	import type { Stack } from '@arbitrary-ui/core/infer/bars';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		fonts,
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

	/** A bar's thickness, the room between bars and between a bar's parts, its rounded end. */
	const BAR = 16;
	const ROW_GAP = 4;
	const PART_GAP = 2;
	const RADIUS = 4;
	/** Room between a row's label, its bar and its value. */
	const COLUMN_GAP = 12;
	/** The narrowest a bar's track gets; the labels give way first. */
	const MIN_TRACK = 128;
	/** Columns' height, the line above them for the top value, the line under them for labels. */
	const PLOT = 192;
	const TOP = 16;
	const BOTTOM = 18;

	let width = $state(0);
	/** Hidden text in the row labels' and the axis' styles, to measure words against. */
	let rowText = $state<HTMLElement>();
	let axisText = $state<HTMLElement>();
	const measure = (probe: HTMLElement | undefined) => {
		void fonts.loaded;
		const ctx = document.createElement('canvas').getContext('2d');
		if (!probe || !ctx) return (s: string) => s.length * 7;
		ctx.font = getComputedStyle(probe).font;
		return (s: string) => ctx.measureText(s).width;
	};
	const rowWidth = $derived(measure(rowText));
	const axisWidth = $derived(measure(axisText));

	/** `text` cut to fit `room`, with an ellipsis where it was cut. */
	function fit(text: string, room: number): string {
		if (rowWidth(text) <= room) return text;
		let n = text.length;
		while (n > 1 && rowWidth(`${text.slice(0, n)}…`) > room) n--;
		return `${text.slice(0, n)}…`;
	}

	// Bars across: the label, the track, the value.
	/**
	 * The widest value as drawn: in tabular digits, which a canvas can't measure. Placed at the
	 * right edge, they don't move with it, so measuring them once drawn settles.
	 */
	let svg = $state<SVGSVGElement>();
	let valueRoom = $state(0);
	$effect(() => {
		void bars;
		void width;
		void fonts.loaded;
		const values = svg?.querySelectorAll<SVGTextElement>('.row-value') ?? [];
		valueRoom = Math.max(
			0,
			...[...values].map((v) => v.getComputedTextLength())
		);
	});
	const labelRoom = $derived(
		Math.min(
			Math.max(0, ...bars.map((b) => rowWidth(b.label))),
			Math.max(0, width - valueRoom - 2 * COLUMN_GAP - MIN_TRACK)
		)
	);
	const trackX = $derived(labelRoom + COLUMN_GAP);
	const trackW = $derived(
		Math.max(1, width - labelRoom - valueRoom - 2 * COLUMN_GAP)
	);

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
		vertical ? TOP + PLOT + BOTTOM : bars.length * (BAR + ROW_GAP) - ROW_GAP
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
			const x = trackX + (trackW * start) / 100;
			const w = (trackW * length) / 100;
			const y = i * (BAR + ROW_GAP);
			return {
				x,
				y,
				w,
				h: BAR,
				clip:
					b.total < 0
						? {
								x,
								y,
								w: w + RADIUS,
								h: BAR
							}
						: {
								x: x - RADIUS,
								y,
								w: w + RADIUS,
								h: BAR
							},
				parts: parts(b.values, w).map((p) => ({
					j: p.j,
					x: x + p.offset,
					y,
					w: p.size,
					h: BAR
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
		class="probe chart-row-label"
		bind:this={rowText}
		aria-hidden="true">0</span
	>
	<span
		class="probe axis-label"
		bind:this={axisText}
		aria-hidden="true">0</span
	>

	<div
		class="plot"
		bind:clientWidth={width}
	>
		{#if width > 0}
			<svg
				bind:this={svg}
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
					{#each bars as b, i (i)}
						{@const y = i * (BAR + ROW_GAP) + BAR / 2}
						<text
							class="row-label"
							x="0"
							{y}
							use:tooltip={b.label}>{fit(b.label, labelRoom)}</text
						>
						<text
							class="row-value"
							x={width}
							{y}
							text-anchor="end">{format(b.total)}</text
						>
					{/each}
					{#if lo < 0}
						<line
							class="baseline"
							x1={trackX + (trackW * at(0)) / 100}
							x2={trackX + (trackW * at(0)) / 100}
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
		.probe {
			position: absolute;
			visibility: hidden;
			pointer-events: none;
		}
		svg {
			display: block;
			overflow: visible;
		}
		text {
			dominant-baseline: central;
		}
		.axis {
			fill: var(--color-muted);
			font-size: 10px;
			font-variant-numeric: tabular-nums;
			dominant-baseline: auto;
		}
		.row-label,
		.row-value {
			fill: var(--color-ink-soft);
			font-size: var(--text-xs);
		}
		.row-value {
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
