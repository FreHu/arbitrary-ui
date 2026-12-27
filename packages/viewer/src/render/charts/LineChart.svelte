<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/shapes/bars';
	import type { DateBucket } from '@arbitrary-ui/core/infer/shapes/buckets';
	import { timeAxis } from '@arbitrary-ui/core/infer/shapes/time-axis';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		otherHolds,
		PointerTip,
		percentScale,
		seriesFill
	} from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import ChartLegend from './ChartLegend.svelte';
	import { nearestTo } from '../clamp';
	import { textWidth } from './chart-rows.svelte';
	import '../palette.css';
	import { stackRows } from './csv-item';
	import ChartMenu from './ChartMenu.svelte';
	import type { MenuItem } from '../menu';

	let {
		stack,
		period,
		locale,
		title,
		format,
		menu,
		onpick
	}: {
		/** Holds periods in time order; a line per series, not stacked. A bar without a `span` is on no line. */
		stack: Stack;
		/** Says how long each period is. */
		period: DateBucket;
		/** Names the language the time axis is written in. */
		locale?: string;
		title: string;
		format: (n: number) => string;
		/** Adds the caller's own lines above the right-click menu's image and CSV. */
		menu?: () => MenuItem[];
		/** Filters the table to the rows in the clicked period. */
		onpick?: (period: number) => void;
	} = $props();

	/** Lists the periods, each where its time is: a stretch without items is as wide as it was long. */
	const points = $derived(
		stack.bars
			.flatMap(({ span, ...p }, i) => (span ? [{ ...p, i, ...span }] : []))
			.sort((a, b) => a.from - b.from)
	);
	/** Holds the items without a date, which have no place on the line. */
	const undated = $derived(stack.bars.findIndex((b) => !b.span));
	const all = $derived(
		points.flatMap((p) => p.values).filter((v) => !Number.isNaN(v))
	);
	/** Tells whether series `j` has a value at point `i`: a period may hold nothing the chart counts. */
	const has = (i: number, j: number) =>
		i in points && !Number.isNaN(points[i].values[j] ?? 0);
	const { lo, hi, at } = $derived(
		percentScale(Math.min(0, ...all), Math.max(0, ...all))
	);
	let width = $state(0);
	let labels = $state<HTMLElement>();
	const axis = $derived(
		timeAxis(
			points[0]?.from ?? 0,
			points.at(-1)?.from ?? 0,
			width,
			textWidth(labels),
			locale,
			period
		)
	);
	const across = (time: number) =>
		((time - axis.min) / (axis.max - axis.min)) * 100;
	/** Gives position in percent of the plot: x by time, y by value from the bottom. */
	const xs = $derived(points.map((p) => across(p.from)));
	const x = (i: number) => xs[i];
	const y = (v: number) => 100 - at(v);
	/** Gives each run of points a line goes through, broken where a period has no value. */
	const runs = (j: number) => {
		const out: string[][] = [[]];
		points.forEach((p, i) => {
			if (has(i, j)) out.at(-1)!.push(`${x(i)},${y(p.values[j] ?? 0)}`);
			else if (out.at(-1)!.length) out.push([]);
		});
		return out.filter((run) => run.length).map((run) => run.join(' '));
	};
	/**
	 * Marks the points a stretch without items lies between, and a point alone: a line drawn straight
	 * across missing periods would read as a value for each of them.
	 */
	const marks = $derived(
		points.flatMap((p, i) => {
			const before = points[i - 1];
			const after = points[i + 1];
			const pause =
				(before && before.to !== p.from) || (after && after.from !== p.to);
			return pause || points.length === 1 ? [i] : [];
		})
	);
	const dots = (j: number) => {
		const beside = points.flatMap((_, i) =>
			[i - 1, i + 1].some((k) => k in points && !has(k, j)) ? [i] : []
		);
		return [...new Set([...marks, ...beside])]
			.filter((i) => has(i, j))
			.map((i) => `M${x(i)} ${y(points[i].values[j] ?? 0)}h0`)
			.join('');
	};
	const color = (j: number) => seriesFill(j, stack.series.length, stack.other);
	const several = $derived(stack.series.length > 1);

	/** Tracks the period under the pointer, and where the pointer is in the plot. */
	const tip = new PointerTip<number>();
	const holds = otherHolds();
	const periodAt = (e: { clientX: number }) => {
		const r = tip.box!.getBoundingClientRect();
		return nearestTo(((e.clientX - r.left) / r.width) * 100, xs);
	};
	const on = (e: PointerEvent) => tip.on(periodAt(e));
	const active = $derived(tip.active);

	let figure = $state<HTMLElement>();
	/** Turns its values into CSV: a line a period, a column a series. */
	const csvRows = () => stackRows(stack);
	/** Lets the keyboard walk the periods, the tooltip over each (PointerTip.keys). */
	const periodKeys = tip.keys({
		marks: () => points.map((_, i) => i),
		place: (i) => {
			return {
				x: (x(i) / 100) * (tip.box?.clientWidth ?? 0),
				y: (tip.box?.clientHeight ?? 0) / 3
			};
		}
	});
</script>

<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
	items={menu}
/>

<figure
	bind:this={figure}
	{...periodKeys}
	class="au-line chart"
	aria-label={t('chart.lineLabel', {
		title,
		from: points[0]?.label ?? '',
		to: points.at(-1)?.label ?? ''
	})}
>
	<figcaption class="chart-caption">
		<span class="chart-title">{title}</span>
		{#if several}
			<ChartLegend
				items={stack.series.map((s, j) => ({
					label: s.label,
					color: color(j),
					shape: 'line',
					title: holds(s)
				}))}
			/>
		{/if}
	</figcaption>

	<div class="body">
		<div class="axis-label">{format(hi)}</div>
		<div
			bind:this={tip.box}
			bind:clientWidth={width}
			class={['plot', { clickable: !!onpick }]}
			role="presentation"
			onclick={(e) => points.length && onpick?.(points[periodAt(e)].i)}
			onpointermove={(e) => points.length && on(e).onpointermove(e)}
			onpointerdown={(e) => points.length && on(e).onpointerdown(e)}
			onpointerleave={(e) => points.length && on(e).onpointerleave(e)}
		>
			<svg
				class="lines"
				viewBox="0 0 100 100"
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				{#if lo < 0}
					<line
						x1="0"
						x2="100"
						y1={y(0)}
						y2={y(0)}
						class="zero"
						vector-effect="non-scaling-stroke"
					/>
				{/if}
				{#each stack.series as s, j (s.key)}
					{#each runs(j) as run, k (k)}
						<polyline
							points={run}
							fill="none"
							stroke={color(j)}
							stroke-width="2"
							stroke-linejoin="round"
							stroke-linecap="round"
							vector-effect="non-scaling-stroke"
							class={{ dim: active !== undefined && several }}
						/>
					{/each}
					<path
						class="mark"
						d={dots(j)}
						stroke={color(j)}
						vector-effect="non-scaling-stroke"
					/>
				{/each}
			</svg>
			{#if active !== undefined}
				{const p = $derived(points[active])}
				<span
					class="cursor"
					style:left="{x(active)}%"
				></span>
				{#each p.values as v, j (j)}
					{#if !Number.isNaN(v)}
						<span
							class="point"
							style:left="{x(active)}%"
							style:top="{y(v)}%"
							style:background={color(j)}
						></span>
					{/if}
				{/each}
			{/if}
		</div>
		<div
			bind:this={labels}
			class="axis-label labels"
		>
			{#each axis.ticks as tick (tick.at)}
				<span
					class="tick"
					style:left="{across(tick.at)}%"
				></span>
				<span
					class={['label', tick.pulled ?? 'centered']}
					style:left={tick.pulled ? undefined : `${across(tick.at)}%`}
				>
					{tick.label}
				</span>
			{/each}
		</div>
	</div>

	{#if undated >= 0}
		{const text = $derived(
			t('chart.undated', { value: format(stack.bars[undated].total) })
		)}
		<p class="note small-note">
			{#if onpick}
				<button
					type="button"
					class="link"
					onclick={() => onpick(undated)}
				>
					{text}
				</button>
			{:else}
				{text}
			{/if}
		</p>
	{/if}

	{#if active !== undefined && tip.at}
		{const p = $derived(points[active])}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 24}
		>
			<div class="tip-head">{p.label}</div>
			{#each stack.series as s, j (s.key)}
				<div class="tip-line tip-key">
					{#if several}
						<span
							class="swatch dot"
							style:background={color(j)}
						></span>
					{/if}
					<span>
						{several
							? `${s.label} · ${format(p.values[j] ?? 0)}`
							: format(p.values[j] ?? 0)}
					</span>
				</div>
				{#if holds(s)}
					<div class="tip-note">{holds(s)}</div>
				{/if}
			{/each}
		</ChartTip>
	{/if}
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		.body {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
		}
		.plot {
			position: relative;
			height: 12rem;
			border-bottom: 1px solid var(--color-line-strong);
		}
		.lines {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			overflow: visible;
		}
		.zero {
			stroke: var(--color-line-strong);
		}
		.mark {
			fill: none;
			stroke-width: 6;
			stroke-linecap: round;
		}
		polyline {
			transition: opacity 120ms;
		}
		polyline.dim {
			opacity: 0.75;
		}
		.cursor {
			position: absolute;
			inset-block: 0;
			width: 1px;
			background-color: color-mix(
				in oklab,
				var(--color-faint) 60%,
				transparent
			);
			pointer-events: none;
		}
		.point {
			position: absolute;
			width: 0.5rem;
			height: 0.5rem;
			translate: -50% -50%;
			border-radius: 9999px;
			box-shadow: 0 0 0 2px var(--color-surface);
			pointer-events: none;
		}
		.labels {
			position: relative;
			height: 0.75rem;
		}
		.label {
			position: absolute;
			white-space: nowrap;
			&.centered {
				translate: -50%;
			}
			&.start {
				left: 0;
			}
			&.end {
				right: 0;
			}
		}
		.tick {
			position: absolute;
			bottom: 100%;
			width: 1px;
			height: 0.25rem;
			background-color: var(--color-line-strong);
		}
		.clickable {
			cursor: pointer;
		}
	}
</style>
