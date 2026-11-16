<script lang="ts">
	import { tooltip } from './tooltip';
	import { axis } from '@arbitrary-ui/core/infer/scatter';
	import type { Spread } from '@arbitrary-ui/core/infer/spread';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { percentScale, PointerTip } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { countFormatter } from './context';
	import './palette.css';
	import { csvItem } from './csv-item';
	import PointerMenu from './PointerMenu.svelte';

	let {
		groups,
		title,
		format
	}: {
		groups: { label: string; spread: Spread }[];
		title: string;
		format: (n: number) => string;
	} = $props();

	const count = countFormatter();

	/** Beyond this the rows get too thin to compare; the table has the rest. */
	const LIMIT = 40;
	const shown = $derived(groups.slice(0, LIMIT));
	const more = $derived(groups.length - shown.length);

	/**
	 * The scale spans the whiskers and a little more: one parcel stuck for weeks would otherwise
	 * squash every box into a sliver. Outliers past it sit at the edge as an arrow.
	 */
	const lows = $derived(Math.min(...shown.map((g) => g.spread.low)));
	const highs = $derived(Math.max(...shown.map((g) => g.spread.high)));
	const pad = $derived((highs - lows) * 0.15);
	/** Rounded out to round numbers, so the scale's ends read as such. */
	const scale = $derived(
		axis(
			Math.max(Math.min(...shown.map((g) => g.spread.min)), lows - pad),
			Math.min(Math.max(...shown.map((g) => g.spread.max)), highs + pad)
		)
	);
	const { lo, hi, at } = $derived(percentScale(scale.min, scale.max));

	/** Label, track, median. */
	const GRID = 'minmax(0, max-content) minmax(8rem, 1fr) max-content';

	const tip = new PointerTip<number>();

	/** Its figures as CSV: a line a group. */
	const csvRows = () => [
		[
			t('chart.csvGroup'),
			t('chart.csvCount'),
			t('chart.csvLowest'),
			t('chart.csvLowerQuartile'),
			t('chart.csvMedian'),
			t('chart.csvUpperQuartile'),
			t('chart.csvHighest')
		],
		...groups.map(({ label, spread: s }) => [
			label,
			s.count,
			s.min,
			s.q1,
			s.median,
			s.q3,
			s.max
		])
	];
</script>

<PointerMenu
	for={tip.box}
	items={() => [csvItem(title, csvRows)]}
/>

<figure
	class="au-spread chart"
	bind:this={tip.box}
	aria-label="{title}: {shown
		.map((g) => `${g.label} ${format(g.spread.median)}`)
		.join(', ')}"
>
	<figcaption class="caption">
		<span class="chart-title">{title}</span>
		<span class="key">{t('chart.spreadKey')}</span>
	</figcaption>
	<div
		class="rows"
		style:grid-template-columns={GRID}
	>
		{#each shown as g, i (i)}
			{@const s = g.spread}
			<span
				class="chart-row-label"
				use:tooltip={g.label}
			>
				{g.label}
			</span>
			<div
				class="track"
				class:dim={tip.active !== undefined && tip.active !== i}
				role="presentation"
				{...tip.on(i)}
			>
				<!-- A whisker each side of the box of the middle half, its median a bar across. -->
				{#each [[s.low, s.q1], [s.q3, s.high]] as [from, to], k (k)}
					<span
						class="whisker"
						style:left="{at(from)}%"
						style:width="{at(to) - at(from)}%"
					></span>
				{/each}
				<span
					class="box"
					style:left="{at(s.q1)}%"
					style:width="max(2px, {at(s.q3) - at(s.q1)}%)"
				></span>
				<span
					class="median"
					style:left="{at(s.median)}%"
				></span>
				{#each s.outliers.filter((o) => o >= lo && o <= hi) as o, k (k)}
					<span
						class="outlier"
						style:left="{at(o)}%"
					></span>
				{/each}
				{#if s.outliers.some((o) => o > hi)}
					<span
						class="beyond high"
						aria-hidden="true"
					>
						›
					</span>
				{/if}
				{#if s.outliers.some((o) => o < lo)}
					<span
						class="beyond low"
						aria-hidden="true"
					>
						‹
					</span>
				{/if}
			</div>
			<span class="chart-row-value">
				{format(s.median)}
			</span>
		{/each}
		<!-- The scale's ends, under the tracks. -->
		<span></span>
		<div class="axis-label ends">
			<span>{format(lo)}</span>
			<span>{format(hi)}</span>
		</div>
		<span></span>
	</div>
	{#if more > 0}
		<p class="note">
			{t('chart.barsFirst', { shown: shown.length, total: groups.length })}
		</p>
	{/if}
	{#if tip.active !== undefined && tip.at}
		{@const g = shown[tip.active]}
		{@const s = g.spread}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 12}
		>
			<div class="tip-head">{g.label}</div>
			<div class="tip-line">
				{t('chart.spreadMedian', { median: format(s.median) })}
			</div>
			<div class="tip-line">
				{t('chart.spreadMiddle', { q1: format(s.q1), q3: format(s.q3) })}
			</div>
			<div class="tip-line">
				{t('chart.spreadRange', { min: format(s.min), max: format(s.max) })}
			</div>
			<div class="tip-note">
				{t('chart.values', {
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
		.rows {
			display: grid;
			align-items: center;
			gap: 0.25rem 0.75rem;
		}
		.track {
			position: relative;
			height: 1rem;
		}
		.dim {
			opacity: 0.4;
			transition: opacity 120ms;
		}
		.whisker {
			position: absolute;
			top: 50%;
			height: 1px;
			background-color: var(--color-neutral-400);
		}
		:global([data-theme='dark']) .whisker {
			background-color: var(--color-neutral-500);
		}
		.box {
			position: absolute;
			inset-block: 0.125rem;
			border: 1px solid var(--cat-1);
			border-radius: var(--radius-sm);
			background-color: color-mix(in oklab, var(--cat-1) 45%, transparent);
		}
		.median {
			position: absolute;
			inset-block: 0;
			width: 0.125rem;
			translate: -50%;
			background-color: var(--cat-1);
		}
		.outlier {
			position: absolute;
			top: 50%;
			width: 0.375rem;
			height: 0.375rem;
			translate: -50% -50%;
			border: 1px solid var(--color-muted);
			border-radius: 9999px;
		}
		/* An arrow past the scale's end, for outliers beyond it. */
		.beyond {
			position: absolute;
			top: 50%;
			font-size: 10px;
			line-height: 1;
			color: var(--color-muted);
			&.high {
				right: 0;
				translate: 100% -50%;
				padding-left: 0.125rem;
			}
			&.low {
				left: 0;
				translate: -100% -50%;
				padding-right: 0.125rem;
			}
		}
		.ends {
			display: flex;
			justify-content: space-between;
		}
		.note {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
	}
</style>
