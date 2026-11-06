<script lang="ts">
	import IconX from '~icons/lucide/x';
	import { niceStep, type Histogram } from '@arbitrary-ui/core/infer/table';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { countFormatter } from './context';

	let {
		data,
		title,
		format,
		onclose
	}: {
		data: Histogram;
		title: string;
		/** Formats a bin edge like the column's values. */
		format: (n: number) => string;
		onclose?: () => void;
	} = $props();

	const count = countFormatter();

	const H = 180;
	const PAD = { top: 8, right: 8, bottom: 28, left: 44 };
	const GAP = 2;
	let width = $state(0);

	const plotW = $derived(Math.max(0, width - PAD.left - PAD.right));
	const plotH = H - PAD.top - PAD.bottom;
	const max = $derived(Math.max(...data.counts, 1));
	const total = $derived(data.counts.reduce((a, b) => a + b, 0));

	/** About four round gridlines on the count axis. */
	const ticks = $derived.by(() => {
		const step = Math.max(1, niceStep(max / 4));
		const out: number[] = [];
		for (let v = 0; v <= max; v += step) out.push(v);
		return out;
	});
	const yMax = $derived(Math.max(max, ticks.at(-1) ?? max));
	const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
	const bw = $derived(data.counts.length ? plotW / data.counts.length : 0);

	/** Label only every k-th position so labels never collide (~70px each). */
	const labelEvery = $derived(Math.max(1, Math.ceil(70 / Math.max(bw, 1))));

	/**
	 * Discrete data labels each bar's value under its centre. Continuous data labels bin edges;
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
					x: PAD.left + (i + 0.5) * bw,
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
				x: PAD.left + i * bw,
				value: data.edges[i],
				anchor: i === 0 ? 'start' : 'middle'
			});
		}
		out.push({
			i: last,
			x: PAD.left + last * bw,
			value: data.edges[last],
			anchor: 'end'
		});
		return out;
	});

	/** Bar path with a 4px rounded top, square at the baseline. */
	function bar(i: number): string {
		const x0 = PAD.left + i * bw + GAP / 2;
		const w = Math.max(1, bw - GAP);
		const top = y(data.counts[i]);
		const base = PAD.top + plotH;
		const r = Math.min(4, w / 2, base - top);
		return `M${x0} ${base}V${top + r}Q${x0} ${top} ${x0 + r} ${top}H${x0 + w - r}Q${x0 + w} ${top} ${x0 + w} ${top + r}V${base}Z`;
	}

	const tip = new PointerTip<number>();
	/** The bin under the pointer, or tapped. */
	const active = $derived(tip.active);
	const range = (i: number) => {
		if (data.discrete) return format(data.edges[i]);
		const ends = { from: format(data.edges[i]), to: format(data.edges[i + 1]) };
		return i === data.counts.length - 1
			? t('chart.binRangeLast', ends)
			: t('chart.binRange', ends);
	};
</script>

<figure class="au-histogram hist relative">
	<div class="mb-1 flex items-center gap-2 text-xs">
		<span class="font-medium text-muted">{title}</span>
		<span class="text-muted tabular-nums">
			· {t('chart.values', { count: total, n: count(total) })}
		</span>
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
	<div
		bind:this={tip.box}
		bind:clientWidth={width}
		class="relative w-full max-w-3xl"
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
				{#each ticks as t (t)}
					<line
						x1={PAD.left}
						x2={PAD.left + plotW}
						y1={y(t)}
						y2={y(t)}
						class="grid"
					/>
					<text
						x={PAD.left - 6}
						y={y(t)}
						dy="0.32em"
						text-anchor="end"
						class="tick"
					>
						{count(t)}
					</text>
				{/each}
				{#each data.counts as c, i (i)}
					{#if c > 0}
						<path
							d={bar(i)}
							class="bar"
							class:dim={active !== undefined && active !== i}
						/>
					{/if}
					<!-- Full-height hit target: easier to hover than a short bar. -->
					<rect
						x={PAD.left + i * bw}
						y={PAD.top}
						width={bw}
						height={plotH}
						fill="transparent"
						role="presentation"
						{...tip.on(i, false)}
					/>
				{/each}
				<line
					x1={PAD.left}
					x2={PAD.left + plotW}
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
					left={Math.min(PAD.left + (active + 0.5) * bw, width - 160)}
					top={Math.max(0, y(data.counts[active]) - 52)}
				>
					<div class="text-ink-soft tabular-nums">
						{range(active)}
					</div>
					<div class="font-medium text-ink tabular-nums">
						{t('chart.values', {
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
	/* Single series: one sequential hue (reference palette blue); no legend, the title names it. */
	.hist {
		--hist-bar: #2a78d6;
		--hist-grid: #e4e4e7;
		--hist-axis: #a1a1aa;
		--hist-text: #71717a;
	}
	:global([data-theme='dark']) .hist {
		--hist-bar: #3987e5;
		--hist-grid: #27272a;
		--hist-axis: #52525b;
		--hist-text: #a1a1aa;
	}
	.bar {
		fill: var(--hist-bar);
		transition: opacity 120ms;
	}
	.bar.dim {
		opacity: 0.4;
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
</style>
