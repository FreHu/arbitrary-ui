<script
	lang="ts"
	module
>
	import { tooltip } from './tooltip';
	import type { ScatterPoint } from './scatter-points';
</script>

<script lang="ts">
	import ChartCloseButton from './ChartCloseButton.svelte';
	import { axis, correlation } from '@arbitrary-ui/core/infer/scatter';
	import { extent } from '@arbitrary-ui/core/infer/guards';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip, seriesFill } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { SELECT } from './table-view';
	import { countFormatter } from './context';
	import './palette.css';
	import ChartMenu from './ChartMenu.svelte';

	let {
		points,
		series,
		title,
		xLabel,
		yLabel,
		formatX,
		formatY,
		yOptions,
		y = $bindable(),
		colorOptions,
		color = $bindable(),
		onclose
	}: {
		points: ScatterPoint[];
		/** Lists the colour column's values, in palette order; empty without one. */
		series: string[];
		title: string;
		xLabel: string;
		yLabel: string;
		formatX: (n: number) => string;
		formatY: (n: number) => string;
		/** Lists the columns the vertical axis can show. */
		yOptions: { key: string; label: string }[];
		y: string;
		/** Lists the columns the dots can be coloured by. */
		colorOptions: { key: string; label: string }[];
		color: string | undefined;
		onclose?: () => void;
	} = $props();

	const count = countFormatter();

	/** Past this many, dots pile into a blot and the page slows; an even sample still shows the shape. */
	const LIMIT = 3000;
	const shown = $derived(
		points.length <= LIMIT
			? points
			: points.filter((_, i) => i % Math.ceil(points.length / LIMIT) === 0)
	);

	const H = 260;
	const PAD = {
		top: 8,
		right: 12,
		bottom: 28,
		left: 52
	};
	let width = $state(0);
	const plotW = $derived(Math.max(0, width - PAD.left - PAD.right));
	const plotH = H - PAD.top - PAD.bottom;

	/** Spread into Math.min, a column's every value overflows the stack. */
	const axisOver = (values: number[]) => {
		const e = extent(values) ?? { min: 0, max: 0 };
		return axis(e.min, e.max);
	};
	const xs = $derived(points.map((p) => p.x));
	const ys = $derived(points.map((p) => p.y));
	const xAxis = $derived(axisOver(xs));
	const yAxis = $derived(axisOver(ys));
	const px = (v: number) =>
		PAD.left + ((v - xAxis.min) / (xAxis.max - xAxis.min)) * plotW;
	const py = (v: number) =>
		PAD.top + plotH - ((v - yAxis.min) / (yAxis.max - yAxis.min)) * plotH;
	const r = $derived(correlation(xs, ys));

	const fill = (i: number) =>
		series.length ? seriesFill(i, series.length, false) : 'var(--cat-1)';

	/** The end labels stay inside the plot; the rest centre on their tick. */
	function anchor(i: number, n: number) {
		if (i === 0) return 'start';
		return i === n - 1 ? 'end' : 'middle';
	}

	const tip = new PointerTip<number>();

	let figure = $state<HTMLElement>();
	/** Turns its dots into CSV: a line a dot, with the colour column's value when there is one. */
	const csvRows = () => {
		const by = colorOptions.find((o) => o.key === color)?.label;
		return [
			[t('chart.csvName'), xLabel, yLabel, ...(by ? [by] : [])],
			...points.map((p) => [
				p.label,
				p.x,
				p.y,
				...(by ? [series[p.series] ?? ''] : [])
			])
		];
	};
</script>

<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
/>

<figure
	bind:this={figure}
	class="au-scatter chart scatter"
>
	<div class="chart-header">
		<span class="chart-title">{title}</span>
		<span>
			· {t('count.items', { count: points.length, n: count(points.length) })}
			{#if r !== undefined}
				· {t('chart.correlation', { r: r.toFixed(2) })}
			{/if}
		</span>
		<select
			bind:value={y}
			aria-label={t('chart.scatterAgainst')}
			use:tooltip={t('chart.scatterAgainst')}
			class={SELECT}
		>
			{#each yOptions as o (o.key)}<option value={o.key}>
					{o.label}
				</option>{/each}
		</select>
		{#if colorOptions.length}
			<select
				bind:value={color}
				aria-label={t('chart.colourBy')}
				class={SELECT}
			>
				<option value={undefined}>{t('chart.noColour')}</option>
				{#each colorOptions as o (o.key)}<option value={o.key}>
						{t('chart.colouredBy', { column: o.label })}
					</option>{/each}
			</select>
		{/if}
		{#if onclose}
			<ChartCloseButton
				{title}
				{onclose}
			/>
		{/if}
	</div>
	{#if series.length}
		<ul class="legend">
			{#each series as s, i (i)}
				<li class="legend-item">
					<span
						class="swatch dot"
						style:background={fill(i)}
					></span>
					<span class="series">{s}</span>
				</li>
			{/each}
		</ul>
	{/if}
	<div
		bind:this={tip.box}
		bind:clientWidth={width}
		class="plot"
	>
		{#if width}
			<svg
				{width}
				height={H}
				role="img"
				aria-label={t('chart.scatterLabel', {
					title,
					x: xLabel,
					y: yLabel,
					count: points.length
				})}
			>
				{#each yAxis.ticks as v (v)}
					<line
						x1={PAD.left}
						x2={PAD.left + plotW}
						y1={py(v)}
						y2={py(v)}
						class="gridline"
					/>
					<text
						x={PAD.left - 6}
						y={py(v)}
						dy="0.32em"
						text-anchor="end"
						class="tick"
					>
						{formatY(v)}
					</text>
				{/each}
				{#each xAxis.ticks as v, i (v)}
					<text
						x={px(v)}
						y={PAD.top + plotH + 16}
						text-anchor={anchor(i, xAxis.ticks.length)}
						class="tick"
					>
						{formatX(v)}
					</text>
				{/each}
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
			</svg>
			<div class="axis-label axes">
				<span style:padding-left="{PAD.left}px">↑ {yLabel}</span>
				<span>{xLabel} →</span>
			</div>
		{/if}
	</div>
	{#if tip.active !== undefined && tip.at}
		{@const p = shown[tip.active]}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 40}
		>
			<div class="tip-head">{p.label}</div>
			<div class="tip-line">
				{xLabel}: {formatX(p.x)}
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
		.series {
			color: var(--color-ink-soft);
		}
		.plot {
			position: relative;
			width: 100%;
		}
		.gridline {
			stroke: var(--color-line);
		}
		.tick {
			fill: var(--color-neutral-500);
			font-size: 10px;
			font-variant-numeric: tabular-nums;
		}
		.axes {
			display: flex;
			justify-content: space-between;
		}
	}
</style>
