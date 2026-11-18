<script
	module
	lang="ts"
>
	/** A line drawn over the bars: a value per bar, in the bars' order. */
	export interface BarLine {
		label: string;
		values: number[];
	}
</script>

<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/bars';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { ChartRows, ROW, ROW_GAP, textWidth } from './chart-rows.svelte';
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
		grouped = false,
		lines = [],
		categoryTitle = '',
		valueTitle = '',
		range,
		menu
	}: {
		/** One series draws plain bars (negatives allowed); more stack, in series order, or stand side by side when `grouped`. */
		stack: Stack;
		title: string;
		format: (n: number) => string;
		/** Columns over time instead of bars across categories. */
		vertical?: boolean;
		/** Several series side by side within each group, not stacked. */
		grouped?: boolean;
		/** Lines over the bars, on the same scale, each point at the middle of its group. */
		lines?: BarLine[];
		/** The groups' axis title, and the values' axis title. */
		categoryTitle?: string;
		valueTitle?: string;
		/** The value axis from `min` to `max`, in place of one fitted to the values; marks past it are cut at its edge. */
		range?: { min: number; max: number };
		/** The caller's own lines, above the right-click menu's picture and CSV. */
		menu?: () => MenuItem[];
	} = $props();

	const uid = $props.id();

	/** Beyond this the bars get too thin to point at; the table has the rest. */
	const LIMIT = $derived(vertical ? 60 : 40);
	const bars = $derived(stack.bars.slice(0, LIMIT));
	const more = $derived(stack.bars.length - bars.length);
	const several = $derived(stack.series.length > 1);
	const stacked = $derived(several && !grouped);
	/** Bars side by side in each group: one per series when grouped, else one. */
	const of = $derived(grouped && several ? stack.series.length : 1);
	/** The pointer picks a whole group, its tooltip naming every series, when there's more than one figure per group. */
	const byGroup = $derived(of > 1 || lines.length > 0);

	/** What a bar's height stands for: each value side by side, else the total. */
	const heights = (b: Stack['bars'][number]) => (of > 1 ? b.values : [b.total]);
	const values = $derived([
		...bars.flatMap(heights),
		...lines.flatMap((l) => l.values.slice(0, bars.length))
	]);
	const fixed = $derived(range && range.max > range.min ? range : undefined);
	const { lo, at, span, hi } = $derived(
		fixed
			? percentScale(fixed.min, fixed.max)
			: percentScale(Math.min(0, ...values), Math.max(0, ...values))
	);
	/** Where bars start: zero, or the range's end nearest to it. */
	const base = $derived(Math.min(hi, Math.max(lo, 0)));
	const outside = $derived(
		fixed !== undefined && values.some((v) => v < lo || v > hi)
	);

	const fill = (j: number) => seriesFill(j, stack.series.length, stack.other);
	const lineColour = (k: number) =>
		`var(--cat-${((stack.series.length + k) % 8) + 1})`;

	/** The room between a bar's parts, its rounded end, between bars side by side. */
	const PART_GAP = 2;
	const RADIUS = 4;
	const SIDE_GAP = 1;
	/** Columns' height, the line above them for the top value, the line under them for labels. */
	const PLOT = 192;
	const TOP = 16;
	const BOTTOM = 18;
	/** A line of axis title. */
	const TITLE_LINE = 16;
	/** How thick each of several bars across is. */
	const SIDE = 10;

	// Bars across: the label, the track, the value.
	const rows = new ChartRows(() => bars.map((b) => b.label));
	const width = $derived(rows.width);

	/** Hidden text in the axis' style, to measure the labels under columns against. */
	let axisText = $state<HTMLElement>();
	const axisWidth = $derived(textWidth(axisText));

	// Columns: the value axis' title and, when a set range doesn't start at zero, both its ends at the left.
	const titleRoom = $derived(vertical && valueTitle ? TITLE_LINE : 0);
	const scaleRoom = $derived(
		vertical && fixed && lo !== 0
			? Math.max(axisWidth(format(lo)), axisWidth(format(hi))) + 6
			: 0
	);
	const plotX = $derived(titleRoom + scaleRoom);
	const plotW = $derived(Math.max(1, width - plotX));
	// A slot each, labels under them.
	const slot = $derived((plotW + PART_GAP) / Math.max(1, bars.length));
	const columnW = $derived(Math.max(1, slot - PART_GAP));
	/** Labels under columns thin out so they don't run into each other: every one that fits, with a gap. */
	const every = $derived(
		vertical
			? labelStride(slot, Math.max(...bars.map((b) => axisWidth(b.label))) + 8)
			: 1
	);
	const columnY = (percent: number) => TOP + PLOT * (1 - percent / 100);

	// Bars across: the groups' title above them, the values' axis under them.
	const head = $derived(!vertical && categoryTitle ? TITLE_LINE : 0);
	const band = $derived(of > 1 ? of * SIDE + (of - 1) * SIDE_GAP : ROW);
	const bandY = (i: number) => head + i * (band + ROW_GAP);
	const rowsEnd = $derived(bandY(bars.length) - ROW_GAP);
	const foot = $derived(
		!vertical && (valueTitle || fixed) ? TITLE_LINE + 2 : 0
	);

	const height = $derived(
		vertical
			? TOP + PLOT + BOTTOM + (categoryTitle ? TITLE_LINE : 0)
			: rowsEnd + foot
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

	/**
	 * Bar `k` of group `i`, from the base to `value`, its box and its parts (`values`, stacked);
	 * `series` is the series a lone part stands for.
	 */
	function barBox(
		i: number,
		k: number,
		value: number,
		values: number[],
		series?: number
	) {
		const start = at(Math.min(base, value));
		const length = span(Math.abs(value - base));
		const below = value < base;
		const partOf = (j: number) => series ?? j;
		if (vertical) {
			const w = Math.max(1, (columnW - SIDE_GAP * (of - 1)) / of);
			const x = plotX + i * slot + k * (w + SIDE_GAP);
			const h = (PLOT * length) / 100;
			const y = columnY(start) - h;
			return {
				x,
				y,
				w,
				h,
				// The end away from the base is rounded: above it for one above, below for one below.
				clip: {
					x,
					y: below ? y - RADIUS : y,
					w,
					h: h + RADIUS
				},
				parts: parts(values, h).map((p) => ({
					j: partOf(p.j),
					x,
					y: y + h - p.offset - p.size,
					w,
					h: p.size
				}))
			};
		}
		const x = rows.x(start);
		const w = (rows.trackW * length) / 100;
		const h = of > 1 ? SIDE : ROW;
		const y = bandY(i) + k * (SIDE + SIDE_GAP);
		return {
			x,
			y,
			w,
			h,
			clip: {
				x: below ? x : x - RADIUS,
				y,
				w: w + RADIUS,
				h
			},
			parts: parts(values, w).map((p) => ({
				j: partOf(p.j),
				x: x + p.offset,
				y,
				w: p.size,
				h
			}))
		};
	}

	/** Each group's bars: one with its stacked parts, or one a series side by side. */
	const boxes = $derived(
		bars.flatMap((b, i) =>
			of > 1
				? b.values.map((v, k) => ({
						key: `${i}-${k}`,
						group: i,
						...barBox(i, k, v, [v], k)
					}))
				: [
						{
							key: `${i}`,
							group: i,
							...barBox(i, 0, b.total, b.values)
						}
					]
		)
	);

	/** The middle of group `i` across the bars, and where value `v` falls along them. */
	const middle = (i: number) =>
		vertical ? plotX + i * slot + columnW / 2 : bandY(i) + band / 2;
	const along = (v: number) => (vertical ? columnY(at(v)) : rows.x(at(v)));
	const point = (i: number, v: number) =>
		vertical ? { x: middle(i), y: along(v) } : { x: along(v), y: middle(i) };
	const linePoints = (l: BarLine) =>
		l.values
			.slice(0, bars.length)
			.map((v, i) => point(i, v))
			.map((p) => `${p.x},${p.y}`)
			.join(' ');

	/** The plot, where marks past a set range are cut; a line's stroke may reach a little past. */
	const plotBox = $derived(
		vertical
			? {
					x: plotX,
					y: TOP,
					w: plotW,
					h: PLOT
				}
			: {
					x: rows.trackX,
					y: head,
					w: rows.trackW,
					h: rowsEnd - head
				}
	);
	const STROKE = 2;

	const tip = new PointerTip<{ bar: number; series: number }>();
	const dim = (i: number, j: number) =>
		tip.active !== undefined
		&& (tip.active.bar !== i
			|| (!byGroup && stacked && tip.active.series !== j));

	/** A group's figures for a screen reader: every series' value, or its total. */
	const spoken = (b: Stack['bars'][number], i: number) =>
		byGroup
			? `${b.label}: ${[
					...stack.series.map((s, j) => `${s.label} ${format(b.values[j])}`),
					...lines.map((l) => `${l.label} ${format(l.values[i])}`)
				].join(', ')}`
			: `${b.label} ${format(b.total)}`;

	/** Its values as CSV: a line a group, a column a series and a line. */
	const csvRows = () => stackRows(stack, lines, stacked);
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
	aria-label="{title}: {bars.map(spoken).join(byGroup ? '; ' : ', ')}"
>
	<figcaption class="caption">
		<span class="chart-title">{title}</span>
		{#if several || lines.length}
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
				{#each lines as l, k (k)}
					<li class="legend-item">
						<span
							class="swatch line"
							style:background={lineColour(k)}
						></span>
						<span class="series">{l.label}</span>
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
					{#each boxes as box (box.key)}
						<clipPath id="{uid}-bar-{box.key}">
							<rect
								x={box.clip.x}
								y={box.clip.y}
								width={Math.max(0, box.clip.w)}
								height={Math.max(0, box.clip.h)}
								rx={RADIUS}
							/>
						</clipPath>
					{/each}
					{#if fixed}
						<clipPath id="{uid}-plot">
							<rect
								x={plotBox.x}
								y={plotBox.y}
								width={plotBox.w}
								height={plotBox.h}
							/>
						</clipPath>
						<clipPath id="{uid}-plot-lines">
							<rect
								x={plotBox.x - (vertical ? 0 : STROKE)}
								y={plotBox.y - (vertical ? STROKE : 0)}
								width={plotBox.w + (vertical ? 0 : 2 * STROKE)}
								height={plotBox.h + (vertical ? 2 * STROKE : 0)}
							/>
						</clipPath>
					{/if}
				</defs>
				{#if vertical}
					{#if valueTitle}
						<text
							class="axis-title"
							transform="translate({TITLE_LINE / 2}, {TOP
								+ PLOT / 2}) rotate(-90)"
							text-anchor="middle"
							dominant-baseline="central">{valueTitle}</text
						>
					{/if}
					{#if scaleRoom}
						<text
							class="axis"
							x={plotX - 6}
							y={TOP}
							text-anchor="end"
							dominant-baseline="central">{format(hi)}</text
						>
						<text
							class="axis"
							x={plotX - 6}
							y={TOP + PLOT}
							text-anchor="end"
							dominant-baseline="central">{format(lo)}</text
						>
					{:else}
						<text
							class="axis"
							x={plotX}
							y={TOP - 6}>{format(hi)}</text
						>
					{/if}
					<line
						class="baseline"
						x1={plotX}
						x2={width}
						y1={TOP + PLOT}
						y2={TOP + PLOT}
					/>
					<g class="labels">
						{#each bars as b, i (i)}
							{#if i % every === 0}
								<text
									class="axis"
									x={middle(i)}
									y={TOP + PLOT + 13}
									text-anchor="middle">{b.label}</text
								>
							{/if}
						{/each}
					</g>
					{#if categoryTitle}
						<text
							class="axis-title"
							x={plotX + plotW / 2}
							y={TOP + PLOT + BOTTOM + TITLE_LINE / 2}
							text-anchor="middle"
							dominant-baseline="central">{categoryTitle}</text
						>
					{/if}
				{:else}
					{#if categoryTitle}
						<text
							class="axis-title"
							x="0"
							y={TITLE_LINE / 2}
							dominant-baseline="central">{categoryTitle}</text
						>
					{/if}
					<ChartRowText
						layout={rows}
						rows={bars.map((b) => ({
							name: b.label,
							value: byGroup ? '' : format(b.total)
						}))}
						mid={(i) => bandY(i) + band / 2}
					/>
					{#if lo < 0}
						<line
							class="baseline"
							x1={rows.x(at(base))}
							x2={rows.x(at(base))}
							y1={head}
							y2={rowsEnd}
						/>
					{/if}
					{#if foot}
						<g class="scale">
							<text
								class="axis"
								x={rows.x(0)}
								y={rowsEnd + foot / 2 + 2}
								dominant-baseline="central">{format(lo)}</text
							>
							{#if valueTitle}
								<text
									class="axis-title"
									x={rows.x(50)}
									y={rowsEnd + foot / 2 + 2}
									text-anchor="middle"
									dominant-baseline="central">{valueTitle}</text
								>
							{/if}
							<text
								class="axis"
								x={rows.x(100)}
								y={rowsEnd + foot / 2 + 2}
								text-anchor="end"
								dominant-baseline="central">{format(hi)}</text
							>
						</g>
					{/if}
				{/if}
				<g clip-path={fixed ? `url(#${uid}-plot)` : undefined}>
					{#each boxes as box (box.key)}
						<g clip-path="url(#{uid}-bar-{box.key})">
							{#each box.parts as p (p.j)}
								<rect
									class="seg"
									class:dim={dim(box.group, p.j)}
									x={p.x}
									y={p.y}
									width={Math.max(0, p.w)}
									height={Math.max(0, p.h)}
									fill={fill(p.j)}
									role="presentation"
									{...byGroup ? {} : tip.on({ bar: box.group, series: p.j })}
								/>
							{/each}
						</g>
					{/each}
				</g>
				{#if lines.length}
					<g
						class="lines"
						clip-path={fixed ? `url(#${uid}-plot-lines)` : undefined}
					>
						{#each lines as l, k (k)}
							<polyline
								points={linePoints(l)}
								fill="none"
								stroke={lineColour(k)}
								stroke-width={STROKE}
								stroke-linejoin="round"
								stroke-linecap="round"
							/>
						{/each}
						{#if tip.active}
							{@const i = tip.active.bar}
							{#each lines as l, k (k)}
								{#if l.values[i] !== undefined}
									{@const p = point(i, l.values[i])}
									<circle
										class="point"
										cx={p.x}
										cy={p.y}
										r="4"
										fill={lineColour(k)}
									/>
								{/if}
							{/each}
						{/if}
					</g>
				{/if}
				{#if byGroup}
					{#each bars, i (i)}
						<rect
							class="hit"
							x={vertical ? plotX + i * slot - PART_GAP / 2 : rows.trackX}
							y={vertical ? TOP : bandY(i) - ROW_GAP / 2}
							width={vertical ? slot : rows.trackW}
							height={vertical ? PLOT : band + ROW_GAP}
							fill="transparent"
							role="presentation"
							{...tip.on({ bar: i, series: -1 })}
						/>
					{/each}
				{/if}
			</svg>
		{/if}
	</div>

	{#if more > 0 || stack.clipped || stack.notAmounts || outside}
		<p class="note">
			{#if more > 0}{t('chart.barsFirst', {
					shown: bars.length,
					total: stack.bars.length
				})}{/if}
			{#if stack.clipped}{t('chart.negativeLeftOut')}{/if}
			{#if stack.notAmounts}{t('chart.notAmountsLeftOut')}{/if}
			{#if outside}{t('chart.outsideRange')}{/if}
		</p>
	{/if}

	{#if tip.active && tip.at}
		{@const active = tip.active}
		{@const b = bars[active.bar]}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 12}
		>
			<div class="tip-head">{b.label}</div>
			{#if byGroup}
				{#each stack.series as s, j (s.key)}
					<div class="tip-line tip-key">
						<span
							class="swatch"
							style:background={fill(j)}
						></span>
						{s.label} · {format(b.values[j])}
					</div>
				{/each}
				{#each lines as l, k (k)}
					{#if l.values[active.bar] !== undefined}
						<div class="tip-line tip-key">
							<span
								class="swatch line"
								style:background={lineColour(k)}
							></span>
							{l.label} · {format(l.values[active.bar])}
						</div>
					{/if}
				{/each}
				{#if stacked}
					<div class="tip-note">
						{t('chart.total', { total: format(b.total) })}
					</div>
				{/if}
			{:else if stacked}
				{@const v = b.values[active.series]}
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
					{format(b.values[active.series])}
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
		.axis-title {
			fill: var(--color-ink-soft);
			font-size: var(--text-xs);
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
		.lines {
			pointer-events: none;
		}
		.point {
			stroke: var(--color-surface);
			stroke-width: 2;
		}
		.series {
			color: var(--color-ink-soft);
		}
	}
</style>
