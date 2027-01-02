<script
	lang="ts"
	module
>
	import { tooltip } from '../tooltip.svelte.ts';
	import { samplePoints, type ScatterPoint } from './scatter-points';
</script>

<script lang="ts">
	import { sumText } from '../SumText.svelte';
	import ChartTitle from './ChartTitle.svelte';
	import { headedRows } from './csv-item';
	import ChartCloseButton from './ChartCloseButton.svelte';
	import {
		axis,
		correlation,
		quadrantScale
	} from '@arbitrary-ui/core/infer/shapes/scatter';
	import { timeAxis } from '@arbitrary-ui/core/infer/shapes/time-axis';
	import { textWidth } from './chart-rows.svelte';
	import { placeLabels, type Box } from './point-labels';
	import { extentOrZero } from '@arbitrary-ui/core/infer/guards';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip, seriesFill } from './chart.svelte';
	import ValueAxis, { axisRoom, LABEL_GAP } from './ValueAxis.svelte';
	import ChartTip from './ChartTip.svelte';
	import ChartLegend from './ChartLegend.svelte';
	import { SELECT } from '../table/table-view';
	import { countFormatter } from '../context';
	import '../palette.css';
	import ChartMenu from './ChartMenu.svelte';
	import type { MenuItem } from '../menu';

	let {
		points,
		nothing,
		formatDate,
		locale,
		series,
		title,
		xLabel,
		yLabel,
		formatX,
		formatY,
		xOptions = [],
		x = $bindable(),
		yOptions = [],
		y = $bindable(),
		colorOptions = [],
		color = $bindable(),
		quadrants,
		split,
		ends,
		numbered = true,
		menu: extra,
		described,
		onclose
	}: {
		points: ScatterPoint[];
		/** Says why there is no dot, in the plot's place; unset, a plot without dots is drawn empty. */
		nothing?: string;
		/** Writes a dot's `date`; set, the axis across is one of time (`x` on the clock shown, see shownTimes). */
		formatDate?: (date: unknown) => string;
		/** Names the language the time axis is written in. */
		locale?: string;
		/** Lists the color column's values, in palette order; empty without one. */
		series: string[];
		title: string;
		xLabel: string;
		yLabel: string;
		formatX: (n: number) => string;
		formatY: (n: number) => string;
		/** Lists the columns the vertical axis can show; none, no choice is offered. */
		yOptions?: { key: string; label: string }[];
		y?: string;
		/** Lists the columns the horizontal axis can show; none, no choice is offered. */
		xOptions?: { key: string; label: string }[];
		x?: string;
		/** Lists the columns the dots can be colored by. */
		colorOptions?: { key: string; label: string }[];
		color?: string | undefined;
		/**
		 * Makes it a quadrant chart: the axes on the scale their values are given on, split at its
		 * middle (or at `split`) into four, each dot named, the quarters named by the four names (top
		 * right, top left, bottom left, bottom right) or not at all (`true`).
		 */
		quadrants?: true | readonly [string, string, string, string];
		split?: { x?: number; y?: number };
		/**
		 * Names each axis by its ends, as a Mermaid quadrant chart does ("Slow", "Fast"): each under
		 * its half of the axis, one alone under the whole of it; in place of the column names below.
		 */
		ends?: { x?: readonly string[]; y?: readonly string[] };
		/** Shows the axes' numbers and gridlines; off where positions mean nothing (Mermaid's 0–1). */
		numbered?: boolean;
		/** Adds the caller's own lines above the right-click menu's (image, CSV): a diagram's code. */
		menu?: () => MenuItem[];
		/** Names and describes it for screen readers in the author's words (a diagram's `accTitle`, `accDescr`). */
		described?: { title?: string; description?: string };
		onclose?: () => void;
	} = $props();

	const count = countFormatter();

	/** Past this many, dots pile into a blot and the page slows; a sample still shows the shape. */
	const LIMIT = 3000;
	const shown = $derived(samplePoints(points, LIMIT));

	const PAD = {
		top: 8,
		right: 12,
		bottom: 28
	};
	/** Holds the widest number on the vertical axis, as drawn. */
	let yRoom = $state(0);
	/** Holds the room left of the plot: the numbers, and the axis's ends beside them when there are any. */
	const padLeft = $derived(
		(numbered ? axisRoom(yRoom) : 12) + (ends?.y?.length ? 20 : 0)
	);
	let width = $state(0);
	const room = $derived(Math.max(0, width - padLeft - PAD.right));
	/** Sets the plot: a quadrant chart's square, as wide as the pane allows up to 480px, centered. */
	const plotW = $derived(quadrants ? Math.min(room, 480) : room);
	const plotH = $derived(quadrants ? plotW : 260 - PAD.top - PAD.bottom);
	/** Holds the plot's left edge: past the ticks, and centered where it's narrower than the pane. */
	const left = $derived(padLeft + (room - plotW) / 2);
	/** Holds the room under the plot: the ticks, and the axis's ends or the day under them when there are any. */
	const bottom = $derived.by(
		() => PAD.bottom + (ends?.x?.length || xAxis.days ? 16 : 0)
	);
	const H = $derived(PAD.top + plotH + bottom);

	/** Spread into Math.min, a column's every value overflows the stack. */
	const axisOver = (values: number[]) => {
		const e = extentOrZero(values);
		return axis(e.min, e.max);
	};
	const xs = $derived(points.map((p) => p.x));
	const ys = $derived(points.map((p) => p.y));
	const xAxis = $derived.by(() => {
		if (formatDate) {
			const e = extentOrZero(xs);
			return timeAxis(e.min, e.max, plotW, measure, locale);
		}
		const { min, max, ticks } = quadrants ? quadrantScale(xs) : axisOver(xs);
		return {
			min,
			max,
			ticks: ticks.map((at) => ({ at, label: formatX(at) })),
			days: undefined
		};
	});
	const yAxis = $derived(quadrants ? quadrantScale(ys) : axisOver(ys));
	/** Holds where a quadrant chart splits: `split`, else the middle of each axis's scale; dates in the middle. */
	const at = $derived(
		quadrants && {
			x: (formatDate ? undefined : split?.x) ?? (xAxis.min + xAxis.max) / 2,
			y: split?.y ?? (yAxis.min + yAxis.max) / 2
		}
	);
	/** Holds the quarters' names, in Mermaid's order: top right, top left, bottom left, bottom right. */
	const names = $derived(Array.isArray(quadrants) ? quadrants : undefined);
	/** Holds a label, measured for the font the dots' names are drawn in. */
	let probe = $state<SVGTextElement>();
	const measure = $derived(textWidth(probe));
	/** Holds a label in the quarter names' font, to measure them by. */
	let quarterProbe = $state<SVGTextElement>();
	const measureQuarter = $derived(textWidth(quarterProbe));
	/**
	 * Places each quarter's name (top right, top left, bottom left, bottom right): in its outer corner,
	 * or in its middle while there are no dots, as Mermaid draws a chart only sketched out.
	 */
	const nameSpots = $derived.by(() => {
		if (!at || !names) return [];
		const midX = px(at.x);
		const midY = py(at.y);
		const right = left + plotW;
		const foot = PAD.top + plotH;
		if (!shown.length)
			return [
				[(midX + right) / 2, (PAD.top + midY) / 2],
				[(left + midX) / 2, (PAD.top + midY) / 2],
				[(left + midX) / 2, (midY + foot) / 2],
				[(midX + right) / 2, (midY + foot) / 2]
			].map(([x, y]) => ({
				x,
				y: y + 4,
				anchor: 'middle' as const
			}));
		return [
			{
				x: right - 8,
				y: PAD.top + 16,
				anchor: 'end' as const
			},
			{
				x: left + 8,
				y: PAD.top + 16,
				anchor: 'start' as const
			},
			{
				x: left + 8,
				y: foot - 8,
				anchor: 'start' as const
			},
			{
				x: right - 8,
				y: foot - 8,
				anchor: 'end' as const
			}
		];
	});
	/** Holds the quarter names' boxes, which the dots' names keep clear of. */
	const nameBoxes = $derived(
		(names ?? []).map((name, q): Box => {
			const { x, y, anchor } = nameSpots[q];
			const w = measureQuarter(name);
			const from =
				x
				- w
					* {
						start: 0,
						middle: 0.5,
						end: 1
					}[anchor];
			return {
				left: from,
				top: y - 12,
				right: from + w,
				bottom: y + 3
			};
		})
	);
	/** Past this many, names would be a wall of text: hover names each dot. */
	const NAMED = 150;
	const labels = $derived.by(() => {
		if (!quadrants || !width || shown.length > NAMED) return [];
		return placeLabels(
			shown.map((p) => ({
				x: px(p.x),
				y: py(p.y),
				width: measure(p.label)
			})),
			{
				left,
				top: PAD.top,
				right: left + plotW,
				bottom: PAD.top + plotH
			},
			{ blocked: nameBoxes }
		);
	});
	const px = (v: number) =>
		left + ((v - xAxis.min) / (xAxis.max - xAxis.min)) * plotW;
	const py = (v: number) =>
		PAD.top + plotH - ((v - yAxis.min) / (yAxis.max - yAxis.min)) * plotH;
	const r = $derived(correlation(xs, ys));

	const fill = (i: number) =>
		series.length ? seriesFill(i, series.length, false) : 'var(--cat-1)';

	/** The end labels stay inside the plot; the rest center on their tick, as all do on a time axis. */
	function anchor(i: number, n: number) {
		if (formatDate) return 'middle';
		if (i === 0) return 'start';
		return i === n - 1 ? 'end' : 'middle';
	}

	const tip = new PointerTip<number>();

	let figure = $state<HTMLElement>();
	/** Turns its dots into CSV: a line a dot, with the color column's value when there is one. */
	const csvRows = () => {
		const by = colorOptions.find((o) => o.key === color)?.label;
		return headedRows(
			[t('common.name'), xLabel, yLabel, ...(by ? [by] : [])],
			points,
			(p) => [
				p.label,
				p.date ?? p.x,
				p.y,
				...(by ? [series[p.series] ?? ''] : [])
			]
		);
	};
</script>

{#snippet axisOptions(options: { key: string; label: string }[])}
	{#each options as o (o.key)}<option value={o.key}>
			{@render sumText(o.label)}
		</option>{/each}
{/snippet}

<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
	items={() => extra?.() ?? []}
/>

<figure
	bind:this={figure}
	aria-label={title}
	{...tip.keys()}
	class="au-scatter chart scatter"
>
	<div class="chart-header">
		<ChartTitle {title} />
		<span class="chart-about">
			{#if !nothing}
				· {t('common.itemCount', {
					count: points.length,
					n: count(points.length)
				})}
			{/if}
			{#if shown.length < points.length}
				· <span
					class="sampled"
					{@attach tooltip(() => t('chart.sampledTitle'))}
				>
					{t('chart.sampled', { count: shown.length, n: count(shown.length) })}
				</span>
			{/if}
			<!-- A quadrant chart asks which quarter, not how the two go together. -->
			{#if r !== undefined && !quadrants}
				· {t('chart.correlation', { r: r.toFixed(2) })}
			{/if}
		</span>
		<!-- Area, price, by city reads as one phrase: the three wrap together. -->
		<span class="wrap-together">
			{#if xOptions.length}
				<select
					bind:value={x}
					aria-label={t('chart.scatterAcross')}
					{@attach tooltip(() => t('chart.scatterAcross'))}
					class={SELECT}
				>
					<button><selectedcontent></selectedcontent></button>
					{@render axisOptions(xOptions)}
				</select>
			{/if}
			{#if yOptions.length}
				<select
					bind:value={y}
					aria-label={t('chart.scatterAgainst')}
					{@attach tooltip(() => t('chart.scatterAgainst'))}
					class={SELECT}
				>
					<button><selectedcontent></selectedcontent></button>
					{@render axisOptions(yOptions)}
				</select>
			{/if}
			{#if colorOptions.length}
				<select
					bind:value={color}
					aria-label={t('chart.colorBy')}
					class={SELECT}
				>
					<button><selectedcontent></selectedcontent></button>
					<option value={undefined}>{t('chart.noColor')}</option>
					{#each colorOptions as o (o.key)}<option value={o.key}>
							{@render sumText(t('chart.coloredBy', { column: o.label }))}
						</option>{/each}
				</select>
			{/if}
		</span>
		{#if onclose}
			<ChartCloseButton
				{title}
				{onclose}
			/>
		{/if}
	</div>
	{#if series.length && !nothing}
		<ChartLegend
			items={series.map((s, i) => ({
				label: s,
				color: fill(i),
				shape: 'dot'
			}))}
		/>
	{/if}
	{#if nothing}
		<p class="note small-note">{nothing}</p>
	{/if}
	<div
		bind:this={tip.box}
		bind:clientWidth={width}
		class="plot"
	>
		{#if width && !nothing}
			<svg
				{width}
				height={H}
				viewBox="0 0 {width} {H}"
				role="img"
				aria-label={described?.title
					|| t('chart.scatterLabel', {
						title,
						x: xLabel,
						y: yLabel,
						count: points.length
					})}
			>
				{#if described?.description}<desc>{described.description}</desc>{/if}
				{#if at}
					<!-- A quadrant chart's quarters as areas: a frame, the diagonal pairs tinted alike. -->
					{#each [0, 1] as row (row)}
						{#each [0, 1] as col (col)}
							{const x0 = $derived(col ? px(at.x) : left)}
							{const y0 = $derived(row ? py(at.y) : PAD.top)}
							<rect
								x={x0}
								y={y0}
								width={col ? left + plotW - x0 : px(at.x) - left}
								height={row ? PAD.top + plotH - y0 : py(at.y) - PAD.top}
								class={['quarter', { other: row !== col }]}
							/>
						{/each}
					{/each}
					<rect
						x={left}
						y={PAD.top}
						width={plotW}
						height={plotH}
						class="frame"
					/>
				{/if}
				{#if numbered}
					<ValueAxis
						ticks={yAxis.ticks}
						y={py}
						from={left}
						to={left + plotW}
						labelX={left - LABEL_GAP}
						format={formatY}
						bind:room={yRoom}
					/>
				{/if}
				{#each numbered ? xAxis.ticks : [] as tick, i (tick.at)}
					<text
						x={px(tick.at)}
						y={PAD.top + plotH + 16}
						text-anchor={anchor(i, xAxis.ticks.length)}
						class="axis tick"
					>
						{tick.label}
					</text>
				{/each}
				{#if xAxis.days}
					<!-- In the drawing, not under it: an image of the chart keeps its day. -->
					<text
						x={left + plotW / 2}
						y={PAD.top + plotH + 32}
						text-anchor="middle"
						class="axis days"
					>
						{xAxis.days}
					</text>
				{/if}
				<!-- Each axis's ends as words, under (beside) its two halves: Slow, Fast; Expensive, Cheap. -->
				{#each ends?.x ?? [] as end, i (i)}
					{const halves = $derived(ends!.x!.length)}
					<text
						class="end"
						x={left + (plotW * (2 * i + 1)) / (2 * halves)}
						y={PAD.top + plotH + (numbered ? 34 : 18)}
						text-anchor="middle"
					>
						{end}
					</text>
				{/each}
				{#each ends?.y ?? [] as end, i (i)}
					{const halves = $derived(ends!.y!.length)}
					{const cy = $derived(
						PAD.top + plotH - (plotH * (2 * i + 1)) / (2 * halves)
					)}
					{const cx = $derived(left - (numbered ? LABEL_GAP + yRoom : 0) - 10)}
					<text
						class="end"
						x={cx}
						y={cy}
						text-anchor="middle"
						transform="rotate(-90 {cx} {cy})"
					>
						{end}
					</text>
				{/each}
				<!-- Measures the dots' names in the font they are drawn in; never shown. -->
				<text
					bind:this={probe}
					class="point-name"
					visibility="hidden"
					aria-hidden="true"
				>
					M
				</text>
				{#if names}
					<!-- Measures the quarters' names, which the dots' names keep clear of; never shown. -->
					<text
						bind:this={quarterProbe}
						class="quadrant"
						visibility="hidden"
						aria-hidden="true"
					>
						M
					</text>
				{/if}
				{#if at}
					<!-- The quarters: the lines that split them, each one's name in its outer corner (its middle while there are no dots). -->
					<line
						x1={px(at.x)}
						x2={px(at.x)}
						y1={PAD.top}
						y2={PAD.top + plotH}
						class="split"
					/>
					<line
						x1={left}
						x2={left + plotW}
						y1={py(at.y)}
						y2={py(at.y)}
						class="split"
					/>
					{#if names}
						{#each names as name, q (q)}
							<text
								class="au-quadrant quadrant"
								x={nameSpots[q].x}
								y={nameSpots[q].y}
								text-anchor={nameSpots[q].anchor}
							>
								{name}
							</text>
						{/each}
					{/if}
				{/if}
				{#each shown as p, i (i)}
					<circle
						cx={px(p.x)}
						cy={py(p.y)}
						r={tip.active === i ? 5 : 3.5}
						fill={fill(p.series)}
						fill-opacity={tip.active === undefined || tip.active === i
							? 0.75
							: 0.3}
						role="presentation"
						{...tip.on(i)}
					/>
				{/each}
				{#each labels as l (l.i)}
					<text
						class="point-name"
						x={l.x}
						y={l.y}
						text-anchor={l.anchor}
					>
						{shown[l.i].label}
					</text>
				{/each}
			</svg>
			<!-- An axis named by its ends says it in the plot; the column names say it here. -->
			{#if !ends}
				<!-- As wide as the plot reaches: a centered square's right edge, not the pane's. -->
				<div
					class="axis-label axes"
					style:width="{left + plotW}px"
				>
					<span style:padding-left="{left}px">↑ {@render sumText(yLabel)}</span>
					<span>{@render sumText(xLabel)} →</span>
				</div>
			{/if}
		{/if}
	</div>
	{#if tip.active !== undefined && tip.at}
		{const p = $derived(shown[tip.active])}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 40}
		>
			<div class="tip-head">{p.label}</div>
			<div class="tip-line">
				{xLabel}: {formatDate ? formatDate(p.date) : formatX(p.x)}
			</div>
			<div class="tip-line">
				{yLabel}: {formatY(p.y)}
			</div>
			{#if series.length}
				<div class="tip-note">{series[p.series]}</div>
			{/if}
		</ChartTip>
	{/if}
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		.scatter {
			gap: 0.25rem;
			font-size: inherit;
			line-height: inherit;
		}
		.plot {
			position: relative;
			width: 100%;
		}
		/* On paper the pane is narrower than the plot was measured for: it shrinks to fit, not cut off. */
		@media print {
			.plot > svg {
				max-width: 100%;
				height: auto;
			}
			.axes {
				max-width: 100%;
			}
		}
		.axes {
			display: flex;
			justify-content: space-between;
		}
		/* A quadrant chart's split: stronger than the gridlines it crosses. */
		.split {
			stroke: var(--color-line-strong);
			stroke-width: 1.5;
		}
		.quadrant {
			fill: var(--color-muted);
			font-size: 12px;
			font-weight: 600;
		}
		/* The quarters as areas, the diagonal pairs alike, the frame around them. */
		.quarter {
			fill: var(--color-ink);
			fill-opacity: 0.03;
			&.other {
				fill-opacity: 0.07;
			}
		}
		.frame {
			fill: none;
			stroke: var(--color-line-strong);
		}
		.end {
			fill: var(--color-ink-soft);
			font-size: 12px;
		}
		.point-name {
			fill: var(--color-ink-soft);
			font-size: 11px;
			pointer-events: none;
		}
	}
</style>
