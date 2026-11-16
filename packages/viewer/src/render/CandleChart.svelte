<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Candles } from '@arbitrary-ui/core/infer/candles';
	import { rawText } from '@arbitrary-ui/core/infer/table';
	import {
		formatValue,
		type FormatOptions
	} from '@arbitrary-ui/core/infer/values';
	import ChartCloseButton from './ChartCloseButton.svelte';
	import './charts.css';
	import { csvItem } from './csv-item';
	import PointerMenu from './PointerMenu.svelte';

	let {
		candles,
		format,
		labelOf,
		onclose
	}: {
		candles: Candles;
		format: FormatOptions;
		labelOf: (column: string) => string;
		onclose: () => void;
	} = $props();

	const title = t('chart.candles');
	let width = $state(0);

	const PRICE_H = 220;
	const VOL_H = 56;
	const GAP = 10;
	const AXIS_H = 20;
	const LEFT = 64;
	const RIGHT = 10;
	const TOP = 6;

	const bars = $derived(candles.candles);
	const lo = $derived(Math.min(...bars.map((c) => c.low)));
	const hi = $derived(Math.max(...bars.map((c) => c.high)));
	const pad = $derived((hi - lo) * 0.06 || Math.abs(hi || 1) * 0.01 || 1);
	const min = $derived(lo - pad);
	const max = $derived(hi + pad);
	const volMax = $derived(Math.max(1, ...bars.map((c) => c.volume ?? 0)));
	const hasVolume = $derived(bars.some((c) => c.volume !== undefined));
	const plotW = $derived(Math.max(1, width - LEFT - RIGHT));
	const step = $derived(plotW / bars.length);
	const body = $derived(Math.max(1, Math.min(step * 0.6, 12)));
	const x = (i: number) => LEFT + step * (i + 0.5);
	const y = (v: number) => TOP + PRICE_H - ((v - min) / (max - min)) * PRICE_H;
	const volumeTop = $derived(hasVolume ? PRICE_H + GAP : PRICE_H);
	const vy = (v: number) => volumeTop + VOL_H - (v / volMax) * VOL_H;
	const height = $derived(volumeTop + (hasVolume ? VOL_H : 0) + AXIS_H);

	const ticks = $derived(
		[0, 0.25, 0.5, 0.75, 1].map((f) => min + (max - min) * f)
	);
	const priceText = (v: number) =>
		formatValue(candles.columns.close, v, undefined, format).text;
	const volumeText = (v: number) =>
		candles.columns.volume
			? formatValue(candles.columns.volume, v, undefined, format).text
			: '';
	const timeText = (value: unknown) =>
		candles.columns.time
			? formatValue(candles.columns.time, value, undefined, format).text
			: '';
	const tip = (c: (typeof bars)[number]) =>
		[
			candles.columns.time ? timeText(c.time) : '',
			`O ${priceText(c.open)}`,
			`H ${priceText(c.high)}`,
			`L ${priceText(c.low)}`,
			`C ${priceText(c.close)}`,
			c.volume === undefined ? '' : `V ${volumeText(c.volume)}`
		]
			.filter(Boolean)
			.join(' · ');

	let figure = $state<HTMLElement>();
	/** Its candles as CSV, under the data's own column names. */
	const csvRows = () => {
		const { open, high, low, close, time, volume } = candles.columns;
		const names = [time, open, high, low, close, volume].filter(
			(c): c is string => c !== undefined
		);
		return [
			names.map(labelOf),
			...candles.candles.map((c) => [
				...(time ? [rawText(c.time)] : []),
				c.open,
				c.high,
				c.low,
				c.close,
				...(volume ? [c.volume ?? ''] : [])
			])
		];
	};
</script>

<PointerMenu
	for={figure}
	items={() => [csvItem(title, csvRows)]}
/>

<figure
	bind:this={figure}
	class="chart au-candles"
	aria-label={title}
>
	<figcaption class="chart-header">
		<span class="chart-title">{title}</span>
		<ChartCloseButton
			{title}
			{onclose}
		/>
	</figcaption>
	<div
		class="chart-plot"
		bind:clientWidth={width}
	>
		{#if width > 0}
			<svg
				{width}
				{height}
				role="img"
				aria-label={title}
			>
				{#each ticks as value (value)}
					<line
						class="grid"
						x1={LEFT}
						x2={width - RIGHT}
						y1={y(value)}
						y2={y(value)}
					/>
					<text
						class="axis"
						x={LEFT - 6}
						y={y(value) + 3.5}
						text-anchor="end"
					>
						{priceText(value)}
					</text>
				{/each}
				{#each bars as c, i (i)}
					<g>
						<title>{tip(c)}</title>
						<line
							class="wick"
							class:up={c.close >= c.open}
							class:down={c.close < c.open}
							x1={x(i)}
							x2={x(i)}
							y1={y(c.high)}
							y2={y(c.low)}
						/>
						<rect
							class="candle"
							class:up={c.close >= c.open}
							class:down={c.close < c.open}
							x={x(i) - body / 2}
							y={Math.min(y(c.open), y(c.close))}
							width={body}
							height={Math.max(1, Math.abs(y(c.close) - y(c.open)))}
						/>
						{#if c.volume !== undefined}
							<rect
								class="volume"
								class:up={c.close >= c.open}
								class:down={c.close < c.open}
								x={x(i) - body / 2}
								y={vy(c.volume)}
								width={body}
								height={Math.max(1, volumeTop + VOL_H - vy(c.volume))}
							/>
						{/if}
					</g>
				{/each}
				<line
					class="grid"
					x1={LEFT}
					x2={width - RIGHT}
					y1={volumeTop + (hasVolume ? VOL_H : 0)}
					y2={volumeTop + (hasVolume ? VOL_H : 0)}
				/>
				{#if hasVolume}
					<text
						class="axis"
						x={LEFT}
						y={volumeTop + 10}
					>
						{labelOf(candles.columns.volume!)}
					</text>
					<text
						class="axis"
						x={width - RIGHT}
						y={volumeTop + 10}
						text-anchor="end"
					>
						{volumeText(volMax)}
					</text>
				{/if}
				{#if candles.columns.time && bars.length}
					<text
						class="axis"
						x={LEFT}
						y={volumeTop + (hasVolume ? VOL_H : 0) + 14}
					>
						{timeText(bars[0].time)}
					</text>
					<text
						class="axis"
						x={width - RIGHT}
						y={volumeTop + (hasVolume ? VOL_H : 0) + 14}
						text-anchor="end"
					>
						{timeText(bars[bars.length - 1].time)}
					</text>
				{/if}
			</svg>
		{/if}
	</div>
</figure>

<style>
	@layer reset, base, components;

	@layer components {
		.au-candles {
			margin: 0 0 0.5rem;
		}
		svg {
			display: block;
			overflow: visible;
		}
		.grid {
			stroke: var(--color-border);
			stroke-width: 1;
		}
		.wick {
			stroke-width: 1;
		}
		.candle {
			stroke: none;
		}
		.volume {
			stroke: none;
			opacity: 0.35;
		}
		.up {
			stroke: var(--color-good);
			fill: var(--color-good);
		}
		.down {
			stroke: var(--color-bad);
			fill: var(--color-bad);
		}
		.axis {
			fill: var(--color-muted);
			font-size: 10px;
			font-variant-numeric: tabular-nums;
		}
	}
</style>
