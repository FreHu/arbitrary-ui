<script lang="ts">
	import type { GridAxes } from '@arbitrary-ui/core/infer/axes';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { scaleFill } from './scale';
	import { labelStride, PointerTip } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { settings } from './context';
	import { csvItem } from './csv-item';
	import PointerMenu from './PointerMenu.svelte';

	let {
		grid,
		axes,
		title
	}: { grid: number[][]; axes: GridAxes; title: string } = $props();

	const s = settings();
	const number = $derived(
		new Intl.NumberFormat(s.format.locale, { maximumFractionDigits: 6 })
	);
	const rowLabel = $derived(keyLabel(axes.rows.key, s.format));
	const columnLabel = $derived(keyLabel(axes.columns.key, s.format));

	const PAD = {
		top: 4,
		right: 8,
		bottom: 40,
		left: 52
	};
	let width = $state(0);
	const plotW = $derived(Math.max(0, width - PAD.left - PAD.right));
	const plotH = $derived(Math.min(360, Math.max(120, grid.length * 4)));
	const cw = $derived(plotW / grid[0].length);
	const ch = $derived(plotH / grid.length);

	/** Diverging around zero when the values cross it, one hue from the smallest otherwise. */
	const fills = $derived.by(() => {
		let min = Infinity;
		let max = -Infinity;
		for (const r of grid)
			for (const n of r) {
				if (n < min) min = n;
				if (n > max) max = n;
			}
		const range = { min, max };
		const scale = min < 0 && max > 0 ? 'diverge' : 'shade';
		return grid.map((r) =>
			r.map((n) => {
				const f = scaleFill(
					scale,
					n,
					max > min ? (n - min) / (max - min) : 0,
					range
				);
				// Opaque, so neighbours that overlap by a hair to hide gaps don't darken the seam.
				return `color-mix(in oklab, var(--scale-${f.tone}) ${(4 + f.share * 92).toFixed(1)}%, var(--cat-surface))`;
			})
		);
	});

	const ticks = (count: number, k: number) =>
		Array.from({ length: count }, (_, i) => i).filter((i) => i % k === 0);
	const xTicks = $derived(ticks(grid[0].length, labelStride(cw, 48)));
	const yTicks = $derived(ticks(grid.length, labelStride(ch, 16)));

	const tip = new PointerTip<{ r: number; c: number }>();
	const cellAt = (e: PointerEvent) => {
		const box = (e.currentTarget as SVGRectElement).getBoundingClientRect();
		return {
			r: Math.min(grid.length - 1, Math.floor((e.clientY - box.top) / ch)),
			c: Math.min(grid[0].length - 1, Math.floor((e.clientX - box.left) / cw))
		};
	};
	const at = (e: PointerEvent) => tip.on(cellAt(e));
	const active = $derived(tip.active);

	let figure = $state<HTMLElement>();
	/** Its grid as CSV: the columns' values across the top, each row's down the side. */
	const csvRows = () => [
		[`${rowLabel} \\ ${columnLabel}`, ...axes.columns.values],
		...grid.map((row, i) => [axes.rows.values[i], ...row])
	];
</script>

<PointerMenu
	for={figure}
	items={() => [csvItem(title, csvRows)]}
/>

<figure
	bind:this={figure}
	class="au-heatmap heat"
>
	<figcaption class="chart-header caption">
		<span class="chart-title">{title}</span>
		· {rowLabel} × {columnLabel}
	</figcaption>
	<div
		bind:this={tip.box}
		bind:clientWidth={width}
		class="chart-plot"
	>
		{#if width}
			<svg
				{width}
				height={PAD.top + plotH + PAD.bottom}
				role="img"
				aria-label={t('chart.heatmapLabel', {
					title,
					rows: grid.length,
					rowLabel,
					columns: grid[0].length,
					columnLabel
				})}
			>
				<g shape-rendering="crispEdges">
					{#each fills as row, r (r)}
						{#each row as f, c (c)}
							<rect
								x={PAD.left + c * cw}
								y={PAD.top + r * ch}
								width={cw + 0.5}
								height={ch + 0.5}
								style:fill={f}
							/>
						{/each}
					{/each}
				</g>
				{#if active}
					<rect
						x={PAD.left + active.c * cw}
						y={PAD.top + active.r * ch}
						width={cw}
						height={ch}
						class="cursor"
					/>
				{/if}
				{#each yTicks as r (r)}
					<text
						x={PAD.left - 6}
						y={PAD.top + (r + 0.5) * ch}
						dy="0.32em"
						text-anchor="end"
						class="tick"
					>
						{number.format(axes.rows.values[r])}
					</text>
				{/each}
				{#each xTicks as c (c)}
					<text
						x={PAD.left + (c + 0.5) * cw}
						y={PAD.top + plotH + 14}
						text-anchor="middle"
						class="tick"
					>
						{number.format(axes.columns.values[c])}
					</text>
				{/each}
				<text
					x={PAD.left + plotW / 2}
					y={PAD.top + plotH + 32}
					text-anchor="middle"
					class="tick title"
				>
					{columnLabel}
				</text>
				<rect
					x={PAD.left}
					y={PAD.top}
					width={plotW}
					height={plotH}
					fill="transparent"
					role="presentation"
					onpointermove={(e) => at(e).onpointermove(e)}
					onpointerdown={(e) => at(e).onpointerdown(e)}
					onpointerleave={(e) => at(e).onpointerleave(e)}
				/>
			</svg>
			{#if active && tip.at}
				<ChartTip
					left={Math.min(tip.at.x + 12, width - 180)}
					top={Math.max(0, tip.at.y - 56)}
				>
					<div class="tip-line">
						{rowLabel}
						{number.format(axes.rows.values[active.r])} · {columnLabel}
						{number.format(axes.columns.values[active.c])}
					</div>
					<div class="tip-head">
						{number.format(grid[active.r][active.c])}
					</div>
				</ChartTip>
			{/if}
		{/if}
	</div>
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		.heat {
			position: relative;
			--heat-text: var(--color-muted);
			--heat-cursor: var(--color-ink);
		}
		/* One line of text: the title and the axes a space apart, not a gap. */
		.caption {
			display: block;
			margin-bottom: 0.25rem;
		}
		.tick {
			fill: var(--heat-text);
			font-size: 11px;
			font-variant-numeric: tabular-nums;
		}
		.title {
			font-weight: 500;
		}
		.cursor {
			fill: none;
			stroke: var(--heat-cursor);
			stroke-width: 1.5;
			pointer-events: none;
		}
	}
</style>
