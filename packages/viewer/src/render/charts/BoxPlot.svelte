<script lang="ts">
	import ChartTitle from './ChartTitle.svelte';
	import { headedRows } from './csv-item';
	import { ChartRows, ROW, rowY } from './chart-rows.svelte';
	import ChartRowText from './ChartRowText.svelte';
	import { axis } from '@arbitrary-ui/core/infer/shapes/scatter';
	import type { Spread } from '@arbitrary-ui/core/infer/shapes/spread';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { extentOrZero } from '@arbitrary-ui/core/infer/guards';
	import { percentScale, PointerTip } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { countFormatter } from '../context';
	import '../palette.css';
	import ChartMenu from './ChartMenu.svelte';

	let {
		groups,
		title,
		format,
		onpick
	}: {
		groups: { label: string; key?: string; spread: Spread }[];
		title: string;
		format: (n: number) => string;
		/** Filters the table to the rows behind the clicked group. */
		onpick?: (group: number) => void;
	} = $props();

	const count = countFormatter();

	/** Limits the rows drawn: beyond this they get too thin to compare; the table has the rest. */
	const LIMIT = 40;
	const shown = $derived(groups.slice(0, LIMIT));
	const more = $derived(groups.length - shown.length);

	/**
	 * The scale spans the whiskers and a little more: one parcel stuck for weeks would otherwise
	 * squash every box into a sliver. Outliers past it sit at the edge as an arrow.
	 */
	const whiskers = $derived(
		extentOrZero(shown.flatMap((g) => [g.spread.low, g.spread.high]))
	);
	const ends = $derived(
		extentOrZero(shown.flatMap((g) => [g.spread.min, g.spread.max]))
	);
	const lows = $derived(whiskers.min);
	const highs = $derived(whiskers.max);
	const pad = $derived((highs - lows) * 0.15);
	/** Rounds out to round numbers, so the scale's ends read as such. */
	const scale = $derived(
		axis(Math.max(ends.min, lows - pad), Math.min(ends.max, highs + pad))
	);
	const { lo, hi, at } = $derived(percentScale(scale.min, scale.max));

	/** Lays out label, track, median; the scale's ends under the tracks. */
	const rows = new ChartRows(() => shown.map((g) => g.label));
	const x = (v: number) => rows.x(at(v));
	const mid = (i: number) => rowY(i) + ROW / 2;
	const ENDS = 14;
	const height = $derived(rowY(shown.length) + ENDS);

	const tip = new PointerTip<number>();

	/** Turns its figures into CSV: a line a group. */
	const csvRows = () =>
		headedRows(
			[
				t('chart.csvGroup'),
				t('aggregate.count'),
				t('chart.csvLowest'),
				t('chart.csvLowerQuartile'),
				t('aggregate.median'),
				t('chart.csvUpperQuartile'),
				t('chart.csvHighest')
			],
			groups,
			({ label, spread: s }) => [
				label,
				s.count,
				s.min,
				s.q1,
				s.median,
				s.q3,
				s.max
			]
		);
</script>

<ChartMenu
	for={tip.box}
	{title}
	rows={csvRows}
/>

<figure
	class="au-spread chart"
	bind:this={tip.box}
	{...tip.keys()}
	aria-label="{title}: {shown
		.map((g) => `${g.label} ${format(g.spread.median)}`)
		.join(', ')}"
>
	<figcaption class="caption">
		<ChartTitle {title} />
		<span class="key chart-about">{t('chart.boxPlotKey')}</span>
	</figcaption>
	<div
		class="plot"
		bind:clientWidth={rows.width}
	>
		{#if rows.width > 0}
			<svg
				class="chart-svg"
				width={rows.width}
				{height}
				viewBox="0 0 {rows.width} {height}"
				aria-hidden="true"
			>
				<ChartRowText
					layout={rows}
					rows={shown.map((g) => ({
						name: g.label,
						value: format(g.spread.median)
					}))}
				/>
				{#each shown as g, i (i)}
					{const s = $derived(g.spread)}
					{const y = $derived(mid(i))}
					<g
						class={[
							'row',
							{ dim: tip.active !== undefined && tip.active !== i }
						]}
					>
						<!-- A whisker each side of the box of the middle half, its median a bar across. -->
						{#each [[s.low, s.q1], [s.q3, s.high]] as [from, to], k (k)}
							<line
								class="whisker"
								x1={x(from)}
								x2={x(to)}
								y1={y}
								y2={y}
							/>
						{/each}
						<rect
							class="box"
							x={x(s.q1)}
							y={rowY(i) + 2.5}
							width={Math.max(2, x(s.q3) - x(s.q1))}
							height={ROW - 5}
							rx="4"
						/>
						<rect
							class="median"
							x={x(s.median) - 1}
							y={rowY(i)}
							width="2"
							height={ROW}
						/>
						{#each s.outliers.filter((o) => o >= lo && o <= hi) as o, k (k)}
							<circle
								class="outlier"
								cx={x(o)}
								cy={y}
								r="2.5"
							/>
						{/each}
						<!-- An arrow past the scale's end, for outliers beyond it. -->
						{#if s.outliers.some((o) => o > hi)}
							<text
								class="beyond"
								x={rows.trackX + rows.trackW + 2}
								{y}
							>
								›
							</text>
						{/if}
						{#if s.outliers.some((o) => o < lo)}
							<text
								class="beyond"
								x={rows.trackX - 2}
								{y}
								text-anchor="end"
							>
								‹
							</text>
						{/if}
						<rect
							class={['hit', { clickable: !!onpick }]}
							x={rows.trackX}
							y={rowY(i)}
							width={rows.trackW}
							height={ROW}
							role="presentation"
							onclick={() => onpick?.(i)}
							{...tip.on(i)}
						/>
					</g>
				{/each}
				<!-- The scale's ends, under the tracks. -->
				<text
					class="axis"
					x={rows.trackX}
					y={height - 2}
				>
					{format(lo)}
				</text>
				<text
					class="axis"
					x={rows.trackX + rows.trackW}
					y={height - 2}
					text-anchor="end"
				>
					{format(hi)}
				</text>
			</svg>
		{/if}
	</div>
	{#if more > 0}
		<p class="note small-note">
			{t('chart.barsFirst', {
				shown: shown.length,
				count: shown.length,
				total: groups.length
			})}
		</p>
	{/if}
	{#if tip.active !== undefined && tip.at}
		{const g = $derived(shown[tip.active])}
		{const s = $derived(g.spread)}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 12}
		>
			<div class="tip-head">{g.label}</div>
			<div class="tip-line">
				{t('chart.boxPlotMedian', { median: format(s.median) })}
			</div>
			<div class="tip-line">
				{t('chart.boxPlotMiddle', { q1: format(s.q1), q3: format(s.q3) })}
			</div>
			<div class="tip-line">
				{t('chart.boxPlotRange', { min: format(s.min), max: format(s.max) })}
			</div>
			<div class="tip-note">
				{t('common.valueCount', {
					count: s.count,
					n: count(s.count)
				})}{#if s.outliers.length}
					· {t('chart.outliers', { count: s.outliers.length })}{/if}
			</div>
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
			column-gap: 0.75rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.key {
			color: var(--color-muted);
		}
		.row {
			transition: opacity 120ms;
		}
		.dim {
			opacity: 0.4;
		}
		.whisker {
			stroke: var(--color-faint);
			stroke-width: 1;
		}
		:global([data-color-scheme='dark']) .whisker {
			stroke: var(--color-muted);
		}
		.box {
			stroke: var(--cat-1);
			stroke-width: 1;
			fill: color-mix(in oklab, var(--cat-1) 45%, transparent);
		}
		.median {
			fill: var(--cat-1);
		}
		.outlier {
			fill: none;
			stroke: var(--color-muted);
			stroke-width: 1;
		}
		.beyond {
			fill: var(--color-muted);
			font-size: 10px;
			dominant-baseline: central;
		}
		.hit {
			fill: transparent;
		}
		.clickable {
			cursor: pointer;
		}
	}
</style>
