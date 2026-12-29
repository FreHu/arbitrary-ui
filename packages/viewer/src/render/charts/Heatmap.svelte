<script lang="ts">
	import { headedRows } from './csv-item';
	import type { GridAxes } from '@arbitrary-ui/core/infer/shapes/axes';
	import { extentOrZero } from '@arbitrary-ui/core/infer/guards';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { scaleFill } from '../table/scale';
	import { fonts, labelStride, PointerTip } from './chart.svelte';
	import { widestText } from './chart-rows.svelte';
	import { axisRoom, LABEL_GAP } from './ValueAxis.svelte';
	import ChartTip from './ChartTip.svelte';
	import { slotAt } from '../clamp';
	import { gridNumberFormat, settings } from '../context';
	import ChartMenu from './ChartMenu.svelte';
	import ChartCloseButton from './ChartCloseButton.svelte';

	/** Holds a block of cells: rows `rows[0]` up to `rows[1]`, columns likewise, the ends left out. */
	type Block = { rows: [number, number]; columns: [number, number] };

	let {
		grid,
		axes,
		title,
		labels,
		axesInTitle = false,
		outline,
		note,
		picked,
		onpick,
		onclose
	}: {
		grid: number[][];
		axes: GridAxes;
		title: string;
		/** Names what the rows and columns stand for; unset, their keys do. */
		labels?: { rows: string; columns: string };
		/** Leaves the rows and columns out of the caption, where the title names them already ("Time by weekday and hour"). */
		axesInTitle?: boolean;
		/** Outlines a block of cells, with words for the key under the grid (the working week). */
		outline?: Block & { key: string };
		/** Adds a line under the grid: what wasn't counted. */
		note?: string;
		/** Marks the cell the table is filtered to. */
		picked?: { r: number; c: number };
		/** Filters the table to the clicked cell's rows. */
		onpick?: (r: number, c: number) => void;
		onclose?: () => void;
	} = $props();

	const s = settings();
	const number = $derived(gridNumberFormat(s.format.locale));
	const axisText = (v: number | string) =>
		typeof v === 'string' ? v : number.format(v);
	const rowLabel = $derived(labels?.rows ?? keyLabel(axes.rows.key, s.format));
	const columnLabel = $derived(
		labels?.columns ?? keyLabel(axes.columns.key, s.format)
	);

	const PAD = {
		top: 4,
		right: 8,
		bottom: 40
	};
	let width = $state(0);
	/** Holds the rows' labels, to measure the widest as drawn. */
	let rowTicks = $state<SVGGElement>();
	let rowRoom = $state(0);
	const left = $derived(axisRoom(rowRoom));
	// The labels don't move with the plot: measured once drawn, the left edge settles.
	$effect(() => {
		void yTicks.map((r) => axisText(axes.rows.values[r]));
		void fonts.loaded;
		rowRoom = widestText(rowTicks);
	});
	const plotW = $derived(Math.max(0, width - left - PAD.right));
	const plotH = $derived(Math.min(360, Math.max(120, grid.length * 4)));
	const cw = $derived(plotW / grid[0].length);
	const ch = $derived(plotH / grid.length);

	/** Picks fills diverging around zero when the values cross it, one hue from the smallest otherwise. */
	const fills = $derived.by(() => {
		const range = extentOrZero(grid.flat());
		const { min, max } = range;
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
	const cellAt = (e: MouseEvent) => {
		const box = (e.currentTarget as SVGRectElement).getBoundingClientRect();
		return {
			r: slotAt(e.clientY - box.top, ch, grid.length),
			c: slotAt(e.clientX - box.left, cw, grid[0].length)
		};
	};
	const at = (e: PointerEvent) => tip.on(cellAt(e));
	const active = $derived(tip.active);

	let figure = $state<HTMLElement>();
	/** Turns its grid into CSV: the columns' values across the top, each row's down the side. */
	const csvRows = () =>
		headedRows(
			[`${rowLabel} \\ ${columnLabel}`, ...axes.columns.values],
			grid,
			(row, i) => [axes.rows.values[i], ...row]
		);
	/** Lets the keyboard walk the cells, a row at a time with Up and Down (PointerTip.keys). */
	const cellKeys = $derived(
		tip.keys({
			marks: () => grid.flatMap((row, r) => row.map((_, c) => ({ r, c }))),
			place: ({ r, c }) => ({
				x: left + (c + 0.5) * cw,
				y: PAD.top + (r + 0.5) * ch
			}),
			perLine: grid[0]?.length ?? 1
		})
	);
</script>

<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
/>

<figure
	bind:this={figure}
	{...cellKeys}
	class="au-heatmap heat"
>
	<figcaption class={['chart-header caption', { closable: !!onclose }]}>
		<span class="chart-title">{title}</span>
		{#if !axesInTitle}
			<span class="chart-about">· {rowLabel} × {columnLabel}</span>
		{/if}
		{#if onclose}
			<ChartCloseButton
				{title}
				{onclose}
			/>
		{/if}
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
								x={left + c * cw}
								y={PAD.top + r * ch}
								width={cw + 0.5}
								height={ch + 0.5}
								style:fill={f}
							/>
						{/each}
					{/each}
				</g>
				{#if outline}
					<rect
						x={left + outline.columns[0] * cw}
						y={PAD.top + outline.rows[0] * ch}
						width={(outline.columns[1] - outline.columns[0]) * cw}
						height={(outline.rows[1] - outline.rows[0]) * ch}
						class="outline"
					/>
				{/if}
				{#if picked}
					<rect
						x={left + picked.c * cw}
						y={PAD.top + picked.r * ch}
						width={cw}
						height={ch}
						class="cursor picked"
					/>
				{/if}
				{#if active}
					<rect
						x={left + active.c * cw}
						y={PAD.top + active.r * ch}
						width={cw}
						height={ch}
						class="cursor"
					/>
				{/if}
				<g bind:this={rowTicks}>
					{#each yTicks as r (r)}
						<text
							x={left - LABEL_GAP}
							y={PAD.top + (r + 0.5) * ch}
							dy="0.32em"
							text-anchor="end"
							class="tick"
						>
							{axisText(axes.rows.values[r])}
						</text>
					{/each}
				</g>
				{#each xTicks as c (c)}
					<text
						x={left + (c + 0.5) * cw}
						y={PAD.top + plotH + 14}
						text-anchor="middle"
						class="tick"
					>
						{axisText(axes.columns.values[c])}
					</text>
				{/each}
				<text
					x={left + plotW / 2}
					y={PAD.top + plotH + 32}
					text-anchor="middle"
					class="tick title"
				>
					{columnLabel}
				</text>
				<rect
					x={left}
					y={PAD.top}
					width={plotW}
					height={plotH}
					fill="transparent"
					role="presentation"
					class={{ clickable: !!onpick }}
					onclick={(e) => {
						const cell = cellAt(e);
						onpick?.(cell.r, cell.c);
					}}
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
						{axisText(axes.rows.values[active.r])} · {columnLabel}
						{axisText(axes.columns.values[active.c])}
					</div>
					<div class="tip-head">
						{number.format(grid[active.r][active.c])}
					</div>
				</ChartTip>
			{/if}
		{/if}
	</div>
	{#if outline || note}
		<div class="chart-header key">
			{#if outline}
				<span class="key-item">
					<svg
						width="14"
						height="10"
						aria-hidden="true"
					>
						<rect
							x="1"
							y="1"
							width="12"
							height="8"
							class="outline"
						/>
					</svg>
					{outline.key}
				</span>
			{/if}
			{#if note}<span class="small-note">{note}</span>{/if}
		</div>
	{/if}
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		.heat {
			position: relative;
			--heat-text: var(--color-muted);
			--heat-cursor: var(--color-ink);
			--heat-outline: var(--color-ink);
		}
		/* One line of text: the title and the axes a space apart, not a gap. */
		.caption {
			display: block;
			margin-bottom: 0.25rem;
		}
		/* With a close button the line is a row, the button at its end. */
		.caption.closable {
			display: flex;
			gap: 0.25rem;
		}
		.key {
			margin-top: 0.25rem;
		}
		.key-item {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
		}
		.outline {
			fill: none;
			stroke: var(--heat-outline);
			stroke-width: 1.5;
			stroke-dasharray: 4 3;
			pointer-events: none;
		}
		.picked {
			stroke-width: 2.5;
		}
		.clickable {
			cursor: pointer;
		}
		.tick {
			fill: var(--heat-text);
			font-size: 11px;
			font-variant-numeric: tabular-nums;
		}
		.title {
			font-weight: var(--weight-medium);
		}
		.cursor {
			fill: none;
			stroke: var(--heat-cursor);
			stroke-width: 1.5;
			pointer-events: none;
		}
	}
</style>
