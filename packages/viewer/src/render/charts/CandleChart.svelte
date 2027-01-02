<script lang="ts">
	import ChartTitle from './ChartTitle.svelte';
	import { headedRows } from './csv-item';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { extent } from '@arbitrary-ui/core/infer/guards';
	import type { Candles } from '@arbitrary-ui/core/infer/shapes/candles';
	import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
	import { axis } from '@arbitrary-ui/core/infer/shapes/scatter';
	import { valueText } from '@arbitrary-ui/core/infer/table';
	import {
		formatValue,
		type FormatOptions
	} from '@arbitrary-ui/core/infer/values';
	import { PointerTip } from './chart.svelte';
	import ValueAxis, { axisRoom, LABEL_GAP } from './ValueAxis.svelte';
	import ChartCloseButton from './ChartCloseButton.svelte';
	import '../charts.css';
	import ChartMenu from './ChartMenu.svelte';
	import ChartTip from './ChartTip.svelte';
	import { slotAt } from '../clamp';

	let {
		candles,
		format,
		labelOf,
		optionsOf,
		onclose
	}: {
		candles: Candles;
		format: FormatOptions;
		labelOf: (column: string) => string;
		/** Gives a column's options, so prices read as shown in the table: `€46.20`. */
		optionsOf: (column: string) => FieldOptions | undefined;
		onclose: () => void;
	} = $props();

	const title = t('chart.candles');
	let width = $state(0);

	const PRICE_H = 220;
	const VOL_H = 56;
	const GAP = 10;
	const AXIS_H = 20;
	const RIGHT = 10;
	const TOP = 6;
	/** Holds the widest price on the axis, as drawn. */
	let priceRoom = $state(0);
	const left = $derived(axisRoom(priceRoom));

	const bars = $derived(candles.candles);
	/** Lists round prices just outside the lowest and highest. */
	const prices = $derived(
		axis(
			extent(bars.map((c) => c.low))?.min ?? 0,
			extent(bars.map((c) => c.high))?.max ?? 0
		)
	);
	const min = $derived(prices.min);
	const max = $derived(prices.max);
	const volMax = $derived(Math.max(1, ...bars.map((c) => c.volume ?? 0)));
	const hasVolume = $derived(bars.some((c) => c.volume !== undefined));
	const plotW = $derived(Math.max(1, width - left - RIGHT));
	const step = $derived(plotW / bars.length);
	const body = $derived(Math.max(1, Math.min(step * 0.6, 12)));
	const x = (i: number) => left + step * (i + 0.5);
	const y = (v: number) => TOP + PRICE_H - ((v - min) / (max - min)) * PRICE_H;
	const volumeTop = $derived(hasVolume ? PRICE_H + GAP : PRICE_H);
	const vy = (v: number) => volumeTop + VOL_H - (v / volMax) * VOL_H;
	const height = $derived(volumeTop + (hasVolume ? VOL_H : 0) + AXIS_H);

	const shownText = (
		column: string,
		v: unknown,
		fieldOptions = optionsOf(column)
	) => formatValue(column, v, undefined, format, fieldOptions).text;
	const priceText = (v: number) => shownText(candles.columns.close, v);
	/** Writes an axis price with as many decimals as its step needs: €46, not €46.00. */
	const tickText = (v: number) =>
		shownText(candles.columns.close, v, {
			...optionsOf(candles.columns.close),
			decimals: prices.digits
		});
	const volumeText = (v: number) =>
		candles.columns.volume ? shownText(candles.columns.volume, v) : '';
	const timeText = (value: unknown) =>
		candles.columns.time ? shownText(candles.columns.time, value) : '';

	/** Tracks the candle under the pointer: the slot it's in, across the whole height. */
	const tip = new PointerTip<number>();
	const candleAt = (e: PointerEvent) => {
		const r = tip.box!.getBoundingClientRect();
		return slotAt(e.clientX - r.left - left, step, bars.length);
	};
	const on = (e: PointerEvent) => tip.on(candleAt(e));
	/** Builds the tooltip's lines: each price and the volume under the data's own column names. */
	const tipLines = (c: (typeof bars)[number]) => {
		const { open, high, low, close, volume } = candles.columns;
		return [
			[open, priceText(c.open)],
			[high, priceText(c.high)],
			[low, priceText(c.low)],
			[close, priceText(c.close)],
			...(volume && c.volume !== undefined
				? [[volume, volumeText(c.volume)]]
				: [])
		].map(([column, text]) => `${labelOf(column)}: ${text}`);
	};

	let figure = $state<HTMLElement>();
	/** Turns its candles into CSV, under the data's own column names. */
	const csvRows = () => {
		const { open, high, low, close, time, volume } = candles.columns;
		const names = [time, open, high, low, close, volume].filter(
			(c): c is string => c !== undefined
		);
		return headedRows(names.map(labelOf), candles.candles, (c) => [
			...(time ? [valueText(c.time)] : []),
			c.open,
			c.high,
			c.low,
			c.close,
			...(volume ? [c.volume ?? ''] : [])
		]);
	};
	/** Lets the keyboard walk the candles, the tooltip over each (PointerTip.keys). */
	const candleKeys = tip.keys({
		marks: () => bars.map((_, i) => i),
		place: (i) => ({ x: x(i), y: (tip.box?.clientHeight ?? 0) / 3 })
	});
</script>

<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
/>

<figure
	bind:this={figure}
	{...candleKeys}
	class="chart au-candles"
	aria-label={title}
>
	<figcaption class="chart-header">
		<ChartTitle {title} />
		<ChartCloseButton
			{title}
			{onclose}
		/>
	</figcaption>
	<div
		bind:this={tip.box}
		class="chart-plot"
		role="presentation"
		bind:clientWidth={width}
		onpointermove={(e) => bars.length && on(e).onpointermove(e)}
		onpointerdown={(e) => bars.length && on(e).onpointerdown(e)}
		onpointerleave={(e) => bars.length && on(e).onpointerleave(e)}
	>
		{#if width > 0}
			<svg
				class="chart-svg"
				{width}
				{height}
				role="img"
				aria-label={title}
			>
				{#if tip.active !== undefined}
					<line
						class="cursor"
						x1={x(tip.active)}
						x2={x(tip.active)}
						y1={TOP}
						y2={volumeTop + (hasVolume ? VOL_H : 0)}
					/>
				{/if}
				<ValueAxis
					ticks={prices.ticks}
					{y}
					from={left}
					to={width - RIGHT}
					labelX={left - LABEL_GAP}
					format={tickText}
					bind:room={priceRoom}
				/>
				{#each bars as c, i (i)}
					<g>
						<line
							class={[
								'wick',
								{ up: c.close >= c.open, down: c.close < c.open }
							]}
							x1={x(i)}
							x2={x(i)}
							y1={y(c.high)}
							y2={y(c.low)}
						/>
						<rect
							class={[
								'candle',
								{ up: c.close >= c.open, down: c.close < c.open }
							]}
							x={x(i) - body / 2}
							y={Math.min(y(c.open), y(c.close))}
							width={body}
							height={Math.max(1, Math.abs(y(c.close) - y(c.open)))}
						/>
						{#if c.volume !== undefined}
							<rect
								class={[
									'volume',
									{ up: c.close >= c.open, down: c.close < c.open }
								]}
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
					x1={left}
					x2={width - RIGHT}
					y1={volumeTop + (hasVolume ? VOL_H : 0)}
					y2={volumeTop + (hasVolume ? VOL_H : 0)}
				/>
				{#if hasVolume}
					<text
						class="axis"
						x={left}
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
						x={left}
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
		{#if tip.active !== undefined && tip.at}
			{const c = $derived(bars[tip.active])}
			<ChartTip
				left={tip.at.x + 12}
				top={tip.at.y + 12}
			>
				{#if candles.columns.time}
					<div class="tip-head">{timeText(c.time)}</div>
				{/if}
				{#each tipLines(c) as line (line)}
					<div class="tip-line">{line}</div>
				{/each}
			</ChartTip>
		{/if}
	</div>
</figure>

<style>
	@layer reset, base, components;

	@layer components {
		.au-candles {
			margin: 0 0 0.5rem;
		}
		.grid {
			stroke: var(--color-line);
			stroke-width: 1;
		}
		.cursor {
			stroke: var(--color-line-strong);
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
	}
</style>
