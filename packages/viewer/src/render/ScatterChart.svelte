<script
	lang="ts"
	module
>
	import { tooltip } from './tooltip';
	export interface ScatterPoint {
		x: number;
		y: number;
		/** Index into `series`, for the colour; 0 without a colour column. */
		series: number;
		/** What the row is, for the tooltip. */
		label: string;
	}
</script>

<script lang="ts">
	import IconX from '~icons/lucide/x';
	import { axis, correlation } from '@arbitrary-ui/core/infer/scatter';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip, seriesFill } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { SELECT } from './table-view';
	import { countFormatter } from './context';
	import './palette.css';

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
		/** The colour column's values, in palette order; empty without one. */
		series: string[];
		title: string;
		xLabel: string;
		yLabel: string;
		formatX: (n: number) => string;
		formatY: (n: number) => string;
		/** The columns the vertical axis can show. */
		yOptions: { key: string; label: string }[];
		y: string;
		/** The columns the dots can be coloured by. */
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

	const xs = $derived(points.map((p) => p.x));
	const ys = $derived(points.map((p) => p.y));
	const xAxis = $derived(axis(Math.min(...xs), Math.max(...xs)));
	const yAxis = $derived(axis(Math.min(...ys), Math.max(...ys)));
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
</script>

<figure class="au-scatter relative flex max-w-3xl min-w-0 flex-col gap-1">
	<div class="flex flex-wrap items-center gap-2 text-xs">
		<span class="font-medium text-muted">{title}</span>
		<span class="text-muted tabular-nums">
			· {t('count.rows', { count: points.length, n: count(points.length) })}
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
			<button
				class="ml-auto rounded px-1.5 text-muted hover:bg-tint hover:text-ink-soft"
				onclick={onclose}
				aria-label={t('chart.close', { title })}
			>
				<IconX
					class="size-3.5"
					aria-hidden="true"
				/>
			</button>
		{/if}
	</div>
	{#if series.length}
		<ul class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
			{#each series as s, i (i)}
				<li class="flex items-center gap-1.5">
					<span
						class="size-2.5 shrink-0 rounded-full"
						style:background={fill(i)}
					></span>
					<span class="text-ink-soft">{s}</span>
				</li>
			{/each}
		</ul>
	{/if}
	<div
		bind:this={tip.box}
		bind:clientWidth={width}
		class="relative w-full"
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
						class="stroke-line"
					/>
					<text
						x={PAD.left - 6}
						y={py(v)}
						dy="0.32em"
						text-anchor="end"
						class="fill-neutral-500 text-[10px] tabular-nums"
					>
						{formatY(v)}
					</text>
				{/each}
				{#each xAxis.ticks as v, i (v)}
					<text
						x={px(v)}
						y={PAD.top + plotH + 16}
						text-anchor={anchor(i, xAxis.ticks.length)}
						class="fill-neutral-500 text-[10px] tabular-nums"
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
			<div class="flex justify-between text-[10px] text-muted">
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
			<div class="font-medium text-ink">{p.label}</div>
			<div class="text-ink-soft tabular-nums">
				{xLabel}: {formatX(p.x)}
			</div>
			<div class="text-ink-soft tabular-nums">
				{yLabel}: {formatY(p.y)}
			</div>
			{#if series.length}
				<div class="text-muted">{series[p.series]}</div>
			{/if}
		</ChartTip>
	{/if}
</figure>
