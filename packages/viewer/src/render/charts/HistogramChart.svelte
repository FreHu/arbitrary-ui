<script lang="ts">
	import ChartTitle from './ChartTitle.svelte';
	import { binRows } from './csv-item';
	import ChartCloseButton from './ChartCloseButton.svelte';
	import { niceStep, type Histogram } from '@arbitrary-ui/core/infer/table';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { labelStride, PointerTip } from './chart.svelte';
	import ValueAxis, { axisRoom, LABEL_GAP } from './ValueAxis.svelte';
	import ChartTip from './ChartTip.svelte';
	import { countFormatter } from '../context';
	import ChartMenu from './ChartMenu.svelte';

	let {
		data,
		title,
		format,
		onclose,
		onpick
	}: {
		data: Histogram;
		title: string;
		/** Formats a bin edge like the column's values. */
		format: (n: number) => string;
		onclose?: () => void;
		/** Filters the table to the rows in the clicked bin. */
		onpick?: (bin: number) => void;
	} = $props();

	const count = countFormatter();

	const H = 180;
	const PAD = {
		top: 8,
		right: 8,
		bottom: 28
	};
	const GAP = 2;
	let width = $state(0);
	/** Holds the widest count on the axis, as drawn. */
	let countRoom = $state(0);
	const left = $derived(axisRoom(countRoom));

	const plotW = $derived(Math.max(0, width - left - PAD.right));
	const plotH = H - PAD.top - PAD.bottom;
	const max = $derived(Math.max(...data.counts, 1));
	const total = $derived(data.counts.reduce((a, b) => a + b, 0));

	/** Lists about four round gridlines on the count axis. */
	const ticks = $derived.by(() => {
		const step = Math.max(1, niceStep(max / 4));
		const out: number[] = [];
		for (let v = 0; v <= max; v += step) out.push(v);
		return out;
	});
	const yMax = $derived(Math.max(max, ticks.at(-1) ?? max));
	const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
	const bw = $derived(data.counts.length ? plotW / data.counts.length : 0);

	/** Labels only every k-th position so labels never collide (~70px each). */
	const labelEvery = $derived(labelStride(bw, 70));

	/**
	 * Discrete data labels each bar's value under its center. Continuous data labels bin edges;
	 * the last edge is always shown, so a regular label too close to it is dropped.
	 */
	const xLabels = $derived.by(() => {
		type L = {
			i: number;
			x: number;
			value: number;
			anchor: 'start' | 'middle' | 'end';
		};
		const out: L[] = [];
		if (data.discrete) {
			for (let i = 0; i < data.counts.length; i += labelEvery)
				out.push({
					i,
					x: left + (i + 0.5) * bw,
					value: data.edges[i],
					anchor: 'middle'
				});
			return out;
		}
		const last = data.edges.length - 1;
		for (let i = 0; i < last; i += labelEvery) {
			if (i > 0 && last - i < labelEvery) break;
			out.push({
				i,
				x: left + i * bw,
				value: data.edges[i],
				anchor: i === 0 ? 'start' : 'middle'
			});
		}
		out.push({
			i: last,
			x: left + last * bw,
			value: data.edges[last],
			anchor: 'end'
		});
		return out;
	});

	/** Builds a bar path with a 4px rounded top, square at the baseline. */
	function bar(i: number): string {
		const x0 = left + i * bw + GAP / 2;
		const w = Math.max(1, bw - GAP);
		const top = y(data.counts[i]);
		const base = PAD.top + plotH;
		const r = Math.min(4, w / 2, base - top);
		return `M${x0} ${base}V${top + r}Q${x0} ${top} ${x0 + r} ${top}H${x0 + w - r}Q${x0 + w} ${top} ${x0 + w} ${top + r}V${base}Z`;
	}

	const tip = new PointerTip<number>();
	/** Holds the bin under the pointer, or tapped. */
	const active = $derived(tip.active);
	const range = (i: number) => {
		if (data.discrete) return format(data.edges[i]);
		const ends = { from: format(data.edges[i]), to: format(data.edges[i + 1]) };
		return i === data.counts.length - 1
			? t('chart.binRangeLast', ends)
			: t('chart.binRange', ends);
	};

	let figure = $state<HTMLElement>();
	/** Turns its bins into CSV: where each starts and ends, and how many values fall in it. */
	const csvRows = () => binRows(data);
</script>

<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
/>

<figure
	bind:this={figure}
	aria-label={title}
	{...tip.keys()}
	class="au-histogram hist"
>
	<div class="chart-header header">
		<ChartTitle {title} />
		<span class="chart-about">
			· {t('common.valueCount', { count: total, n: count(total) })}
		</span>
		{#if onclose}
			<ChartCloseButton
				{title}
				{onclose}
			/>
		{/if}
	</div>
	<div
		bind:this={tip.box}
		bind:clientWidth={width}
		class="chart-plot"
	>
		{#if width}
			<svg
				{width}
				height={H}
				role="img"
				aria-label={t('chart.histogramLabel', {
					title,
					bins: data.counts.length,
					from: format(data.edges[0]),
					to: format(data.edges.at(-1)!)
				})}
			>
				<ValueAxis
					{ticks}
					{y}
					from={left}
					to={left + plotW}
					labelX={left - LABEL_GAP}
					format={count}
					size="11px"
					bind:room={countRoom}
				/>
				{#each data.counts as c, i (i)}
					{#if c > 0}
						<path
							d={bar(i)}
							class={['bar', { dim: active !== undefined && active !== i }]}
						/>
					{/if}
					<!-- Full-height hit target: easier to hover than a short bar. -->
					<rect
						x={left + i * bw}
						y={PAD.top}
						width={bw}
						height={plotH}
						fill="transparent"
						class={{ clickable: !!onpick }}
						role="presentation"
						onclick={() => onpick?.(i)}
						{...tip.on(i, false)}
					/>
				{/each}
				<line
					x1={left}
					x2={left + plotW}
					y1={PAD.top + plotH}
					y2={PAD.top + plotH}
					class="axis"
				/>
				{#each xLabels as l (l.i)}
					<text
						x={l.x}
						y={PAD.top + plotH + 16}
						text-anchor={l.anchor}
						class="tick"
					>
						{format(l.value)}
					</text>
				{/each}
			</svg>
			{#if active !== undefined}
				<ChartTip
					left={Math.min(left + (active + 0.5) * bw, width - 160)}
					top={Math.max(0, y(data.counts[active]) - 52)}
				>
					<div class="tip-line">
						{range(active)}
					</div>
					<div class="tip-head">
						{t('common.valueCount', {
							count: data.counts[active],
							n: count(data.counts[active])
						})} · {((data.counts[active] / (total || 1)) * 100).toFixed(1)}%
					</div>
				</ChartTip>
			{/if}
		{/if}
	</div>
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		/* Single series: one sequential hue (the first chart color); no legend, the title names it. */
		.hist {
			position: relative;
			--hist-bar: var(--cat-1);
			--hist-grid: var(--color-line);
			--hist-axis: var(--color-faint);
			--hist-text: var(--color-muted);
		}
		.header {
			margin-bottom: 0.25rem;
		}
		.bar {
			fill: var(--hist-bar);
			transition: opacity 120ms;
		}
		.bar.dim {
			opacity: 0.4;
		}
		.clickable {
			cursor: pointer;
		}
		.grid {
			stroke: var(--hist-grid);
			stroke-width: 1;
		}
		.axis {
			stroke: var(--hist-axis);
			stroke-width: 1;
		}
		.tick {
			fill: var(--hist-text);
			font-size: 11px;
			font-variant-numeric: tabular-nums;
		}
	}
</style>
