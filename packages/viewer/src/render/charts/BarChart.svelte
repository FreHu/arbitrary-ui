<script
	module
	lang="ts"
>
	/** Holds a line drawn over the bars: a value per bar, in the bars' order. */
	export interface BarLine {
		label: string;
		values: number[];
	}
</script>

<script lang="ts">
	import type { Stack } from '@arbitrary-ui/core/infer/shapes/bars';
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatList } from '@arbitrary-ui/core/i18n/intl';
	import {
		barLayout,
		BOTTOM,
		PART_GAP,
		PLOT,
		RADIUS,
		TITLE_LINE,
		TOP,
		type Cut
	} from './bar-layout';
	import { ChartRows, ROW_GAP, textWidth } from './chart-rows.svelte';
	import ChartRowText from './ChartRowText.svelte';
	import {
		otherHolds,
		overlayFill,
		PointerTip,
		seriesFill,
		share
	} from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import ChartLegend from './ChartLegend.svelte';
	import '../palette.css';
	import { stackRows } from './csv-item';
	import ChartMenu from './ChartMenu.svelte';
	import type { MenuItem } from '../menu';

	let {
		stack,
		title,
		format,
		vertical = false,
		grouped = false,
		lines = [],
		categoryTitle = '',
		valueTitle = '',
		range,
		menu,
		described,
		onpick,
		unshown
	}: {
		/** Holds the bars: one series draws plain bars; more stack, in series order, a part below zero under the zero line, or stand side by side when `grouped`. Negatives are drawn either way. */
		stack: Stack;
		title: string;
		format: (n: number) => string;
		/** Draws columns over time instead of bars across categories. */
		vertical?: boolean;
		/** Puts several series side by side within each group, not stacked. */
		grouped?: boolean;
		/** Draws lines over the bars, on the same scale, each point at the middle of its group. */
		lines?: BarLine[];
		/** Holds the groups' axis title, and the values' axis title. */
		categoryTitle?: string;
		valueTitle?: string;
		/** Sets the value axis from `min` to `max`, in place of one fitted to the values; a value past it is cut at its edge, marked, and named in a note under the chart. */
		range?: { min: number; max: number };
		/** Adds the caller's own lines above the right-click menu's image and CSV. */
		menu?: () => MenuItem[];
		/** Names and describes it for screen readers in the author's words (a diagram's `accTitle`, `accDescr`). */
		described?: { title?: string; description?: string };
		/** Filters the table to the rows behind the clicked bar or segment. */
		onpick?: (hit: { bar: number; series: number }) => void;
		/**
		 * Says where the bars past the first ones drawn are, given how many are drawn and how many there
		 * are. Without it the note points to the table below, which a chart drawn from text doesn't have.
		 */
		unshown?: (shown: number, total: number) => string;
	} = $props();

	const uid = $props.id();
	const descId = `${uid}-desc`;

	/** Limits the bars drawn: beyond this they get too thin to point at; the table has the rest. */
	const LIMIT = $derived(vertical ? 60 : 40);
	const several = $derived(stack.series.length > 1);
	const stacked = $derived(several && !grouped);
	const bars = $derived(stack.bars.slice(0, LIMIT));
	const more = $derived(stack.bars.length - bars.length);
	/** Counts the bars side by side in each group: one per series when grouped, else one. */
	const of = $derived(grouped && several ? stack.series.length : 1);
	/** The pointer picks a whole group, its tooltip naming every series, when there's more than one figure per group. */
	const byGroup = $derived(of > 1 || lines.length > 0);

	const fill = (j: number) => seriesFill(j, stack.series.length, stack.other);
	const lineColor = (k: number) => overlayFill(k, stack.series.length);

	// Lays out bars across: the label, the track, the value.
	const rows = new ChartRows(() => bars.map((b) => b.label));
	const width = $derived(rows.width);

	/** Holds hidden text in the axis' style, to measure the labels under columns against. */
	let axisText = $state<HTMLElement>();
	const axisWidth = $derived(textWidth(axisText));

	const layout = $derived(
		barLayout({
			bars,
			lines,
			vertical,
			of,
			range,
			valueTitle,
			categoryTitle,
			width,
			trackX: rows.trackX,
			trackW: rows.trackW,
			measure: axisWidth,
			format
		})
	);
	const {
		lo,
		hi,
		at,
		base,
		scaleRoom,
		plotX,
		plotW,
		slot,
		every,
		head,
		band,
		bandY,
		rowsEnd,
		foot,
		height,
		x,
		boxes,
		middle,
		point,
		linePoints
	} = $derived(layout);

	const STROKE = 2;

	const tip = new PointerTip<{ bar: number; series: number }>();
	const holds = otherHolds();
	const dim = (i: number, j: number) =>
		tip.active !== undefined
		&& (tip.active.bar !== i
			|| (!byGroup && stacked && tip.active.series !== j));

	/** Gives a group's figures for a screen reader: every series' value, or its total. */
	const spoken = (b: Stack['bars'][number], i: number) =>
		byGroup
			? `${b.label}: ${[
					...stack.series.map((s, j) => `${s.label} ${format(b.values[j])}`),
					...lines.map((l) => `${l.label} ${format(l.values[i])}`)
				].join(', ')}`
			: `${b.label} ${format(b.total)}`;

	/** Sets the size of the arrowhead that marks a value cut at an edge of the stated range. */
	const MARK = 8;
	/**
	 * Draws the arrowhead at `tip`, pointing past the edge a value was cut at: up or right past the
	 * top, down or left past the start.
	 */
	function arrow(tip: { x: number; y: number }, cut: Cut) {
		const h = MARK;
		const s = cut === 'above' ? 1 : -1;
		const { x: tx, y: ty } = tip;
		return vertical
			? `M${tx - h / 2},${ty + s * h} L${tx + h / 2},${ty + s * h} L${tx},${ty}Z`
			: `M${tx - s * h},${ty - h / 2} L${tx - s * h},${ty + h / 2} L${tx},${ty}Z`;
	}
	/** Finds where a cut bar's arrowhead points from: just past the edge it was cut at. */
	function barTip(
		box: { x: number; y: number; w: number; h: number },
		cut: Cut
	) {
		if (vertical)
			return {
				x: box.x + box.w / 2,
				y: cut === 'above' ? TOP - 2 : TOP + PLOT - 2
			};
		return {
			x: cut === 'above' ? x(100) + MARK + 2 : x(0) + 1,
			y: box.y + box.h / 2
		};
	}
	/** Sets how far from a cut bar's end its break runs across it. */
	const BREAK = 10;
	/**
	 * Draws a zigzag across a cut bar near the end it was cut at, as a broken axis draws one: the bar
	 * goes on past the range. None for a bar cut to nothing.
	 */
	function breakAt(
		box: { x: number; y: number; w: number; h: number },
		cut: Cut
	) {
		if (box.w < 2 || box.h < 2 * BREAK) return undefined;
		if (vertical) {
			const y = cut === 'above' ? box.y + BREAK : box.y + box.h - BREAK;
			const q = box.w / 4;
			return `M${box.x},${y} l${q},-3 l${q},6 l${q},-6 l${q},3`;
		}
		if (box.w < 2 * BREAK) return undefined;
		const xb = cut === 'above' ? box.x + box.w - BREAK : box.x + BREAK;
		const q = box.h / 4;
		return `M${xb},${box.y} l-3,${q} l6,${q} l-6,${q} l3,${q}`;
	}
	/** Finds where a cut point of a line points from: past the point, the way the value lies. */
	function pointTip(group: number, value: number, cut: Cut) {
		const p = point(group, layout.drawn(value));
		const s = cut === 'above' ? 1 : -1;
		return vertical
			? { x: p.x, y: p.y - s * (MARK + 2) }
			: { x: p.x + s * (MARK + 2), y: p.y };
	}

	/** Words a value cut at an edge of the stated range: its tooltip and its name. */
	const cutText = (value: number, cut: Cut) =>
		t(cut === 'above' ? 'chart.cutAbove' : 'chart.cutBelow', {
			value: format(value)
		});
	/** Says, under the chart, which values the stated range leaves out: those above it, those below. */
	const pastRange = $derived.by(() => {
		const said = (cut: Cut) => {
			const values = layout.outside
				.filter((o) => o.cut === cut)
				.map((o) => format(o.value));
			if (!values.length) return undefined;
			const list = formatList(uiLanguage(), 'conjunction', values);
			return cut === 'above'
				? t('chart.pastTop', {
						values: list,
						count: values.length,
						end: format(hi)
					})
				: t('chart.pastStart', {
						values: list,
						count: values.length,
						start: format(lo)
					});
		};
		return [said('above'), said('below')].filter((s) => s !== undefined);
	});

	/** Turns its values into CSV: a line a group, a column a series and a line. */
	const csvRows = () => stackRows(stack, lines, stacked);
</script>

<ChartMenu
	for={tip.box}
	{title}
	rows={csvRows}
	items={menu}
/>

<figure
	class="au-bars chart"
	bind:this={tip.box}
	{...tip.keys()}
	aria-label={[
		described?.title
			|| `${title}: ${bars.map(spoken).join(byGroup ? '; ' : ', ')}`,
		...pastRange
	].join(' ')}
	aria-describedby={described?.description ? descId : undefined}
>
	<figcaption class="chart-caption">
		<span class="chart-title">{title}</span>
		{#if several || lines.length}
			<ChartLegend
				items={[
					...stack.series.map((s, j) => ({
						label: s.label,
						color: fill(j),
						title: holds(s)
					})),
					...lines.map((l, k) => ({
						label: l.label,
						color: lineColor(k),
						shape: 'line' as const
					}))
				]}
			/>
		{/if}
	</figcaption>

	<span
		class="probe axis-label"
		bind:this={axisText}
		aria-hidden="true"
	>
		0
	</span>

	<div
		class="plot"
		bind:clientWidth={rows.width}
	>
		{#if width > 0}
			<svg
				class="chart-svg"
				{width}
				{height}
				viewBox="0 0 {width} {height}"
				aria-hidden="true"
			>
				<defs>
					{#each boxes as box (box.key)}
						<clipPath id="{uid}-bar-{box.key}">
							<rect
								x={box.clip.x}
								y={box.clip.y}
								width={Math.max(0, box.clip.w)}
								height={Math.max(0, box.clip.h)}
								rx={RADIUS}
							/>
						</clipPath>
					{/each}
				</defs>
				{#if vertical}
					{#if valueTitle}
						<text
							class="axis-title"
							transform="translate({TITLE_LINE / 2}, {TOP
								+ PLOT / 2}) rotate(-90)"
							text-anchor="middle"
							dominant-baseline="central"
						>
							{valueTitle}
						</text>
					{/if}
					{#if scaleRoom}
						<text
							class="axis"
							x={plotX - 6}
							y={TOP}
							text-anchor="end"
							dominant-baseline="central"
						>
							{format(hi)}
						</text>
						<text
							class="axis"
							x={plotX - 6}
							y={TOP + PLOT}
							text-anchor="end"
							dominant-baseline="central"
						>
							{format(lo)}
						</text>
					{:else}
						<text
							class="axis"
							x={plotX}
							y={TOP - 6}
						>
							{format(hi)}
						</text>
					{/if}
					<g class="labels">
						{#each bars as b, i (i)}
							{#if i % every === 0}
								<text
									class="axis"
									x={middle(i)}
									y={TOP + PLOT + 13}
									text-anchor="middle"
								>
									{b.label}
								</text>
							{/if}
						{/each}
					</g>
					{#if categoryTitle}
						<text
							class="axis-title"
							x={plotX + plotW / 2}
							y={TOP + PLOT + BOTTOM + TITLE_LINE / 2}
							text-anchor="middle"
							dominant-baseline="central"
						>
							{categoryTitle}
						</text>
					{/if}
				{:else}
					{#if categoryTitle}
						<text
							class="axis-title"
							x="0"
							y={TITLE_LINE / 2}
							dominant-baseline="central"
						>
							{categoryTitle}
						</text>
					{/if}
					<ChartRowText
						layout={rows}
						rows={bars.map((b) => ({
							name: b.label,
							value: byGroup ? '' : format(b.total)
						}))}
						mid={(i) => bandY(i) + band / 2}
					/>
					{#if foot}
						<g class="scale">
							<text
								class="axis"
								x={x(0)}
								y={rowsEnd + foot / 2 + 2}
								dominant-baseline="central"
							>
								{format(lo)}
							</text>
							{#if valueTitle}
								<text
									class="axis-title"
									x={x(50)}
									y={rowsEnd + foot / 2 + 2}
									text-anchor="middle"
									dominant-baseline="central"
								>
									{valueTitle}
								</text>
							{/if}
							<text
								class="axis"
								x={x(100)}
								y={rowsEnd + foot / 2 + 2}
								text-anchor="end"
								dominant-baseline="central"
							>
								{format(hi)}
							</text>
						</g>
					{/if}
				{/if}
				{#each boxes as box (box.key)}
					<g clip-path="url(#{uid}-bar-{box.key})">
						{#each box.parts as p (p.j)}
							<rect
								class={[
									'seg',
									{ dim: dim(box.group, p.j), clickable: !byGroup && !!onpick }
								]}
								x={p.x}
								y={p.y}
								width={Math.max(0, p.w)}
								height={Math.max(0, p.h)}
								fill={fill(p.j)}
								role="presentation"
								onclick={() =>
									!byGroup && onpick?.({ bar: box.group, series: p.j })}
								{...byGroup ? {} : tip.on({ bar: box.group, series: p.j })}
							/>
						{/each}
					</g>
				{/each}
				<!-- A bar past the range the author stated is cut at its edge: an arrowhead there says
				     so, its value as written in its tooltip. -->
				{#each boxes as box (box.key)}
					{#if box.cut}
						{const zigzag = breakAt(box, box.cut)}
						{#if zigzag}
							<path
								class="cut-break"
								d={zigzag}
							/>
						{/if}
						<path
							class="cut"
							d={arrow(barTip(box, box.cut), box.cut)}
							fill={fill(box.parts[0]?.j ?? 0)}
						>
							<title>{cutText(box.value, box.cut)}</title>
						</path>
					{/if}
				{/each}
				<!-- Where the bars start, over them: zero, between the parts above and below it. Bars
				     across draw it only where some go below zero. -->
				{#if vertical}
					<line
						class="baseline"
						x1={plotX}
						x2={width}
						y1={TOP + PLOT * (1 - at(base) / 100)}
						y2={TOP + PLOT * (1 - at(base) / 100)}
					/>
				{:else if lo < 0}
					<line
						class="baseline"
						x1={x(at(base))}
						x2={x(at(base))}
						y1={head}
						y2={rowsEnd}
					/>
				{/if}
				{#if lines.length}
					<g class="lines">
						{#each lines as l, k (k)}
							<polyline
								points={linePoints(l)}
								fill="none"
								stroke={lineColor(k)}
								stroke-width={STROKE}
								stroke-linejoin="round"
								stroke-linecap="round"
							/>
						{/each}
						{#each layout.outside as o, n (n)}
							{#if o.line !== undefined}
								<path
									class="cut"
									d={arrow(pointTip(o.group, o.value, o.cut), o.cut)}
									fill={lineColor(o.line)}
								>
									<title>{cutText(o.value, o.cut)}</title>
								</path>
							{/if}
						{/each}
						{#if tip.active}
							{const i = $derived(tip.active.bar)}
							{#each lines as l, k (k)}
								{#if l.values[i] !== undefined}
									{const p = $derived(point(i, l.values[i]))}
									<circle
										class="point"
										cx={p.x}
										cy={p.y}
										r="4"
										fill={lineColor(k)}
									/>
								{/if}
							{/each}
						{/if}
					</g>
				{/if}
				{#if byGroup}
					{#each bars, i (i)}
						<rect
							class={['hit', { clickable: !!onpick }]}
							x={vertical ? plotX + i * slot - PART_GAP / 2 : rows.trackX}
							y={vertical ? TOP : bandY(i) - ROW_GAP / 2}
							width={vertical ? slot : rows.trackW}
							height={vertical ? PLOT : band + ROW_GAP}
							fill="transparent"
							role="presentation"
							onclick={() => onpick?.({ bar: i, series: -1 })}
							{...tip.on({ bar: i, series: -1 })}
						/>
					{/each}
				{/if}
			</svg>
		{/if}
	</div>

	{#each pastRange as said, n (n)}
		<p class="note small-note past-range">{said}</p>
	{/each}
	{#if more > 0 || stack.notAmounts}
		<p class="note small-note">
			{#if more > 0}{unshown
					? unshown(bars.length, stack.bars.length)
					: t('chart.barsFirst', {
							shown: bars.length,
							count: bars.length,
							total: stack.bars.length
						})}{/if}
			{#if stack.notAmounts}{t('chart.notAmountsLeftOut')}{/if}
		</p>
	{/if}

	{#if tip.active && tip.at}
		{const active = $derived(tip.active)}
		{const b = $derived(bars[active.bar])}
		<ChartTip
			left={tip.at.x + 12}
			top={tip.at.y + 12}
		>
			<div class="tip-head">{b.label}</div>
			{#if byGroup}
				{#each stack.series as s, j (s.key)}
					<div class="tip-line tip-key">
						<span
							class="swatch"
							style:background={fill(j)}
						></span>
						{s.label} · {format(b.values[j])}
					</div>
					{#if holds(s)}
						<div class="tip-note">{holds(s)}</div>
					{/if}
				{/each}
				{#each lines as l, k (k)}
					{#if l.values[active.bar] !== undefined}
						<div class="tip-line tip-key">
							<span
								class="swatch line"
								style:background={lineColor(k)}
							></span>
							{l.label} · {format(l.values[active.bar])}
						</div>
					{/if}
				{/each}
				{#if stacked}
					<div class="tip-note">
						{t('chart.total', { total: format(b.total) })}
					</div>
				{/if}
			{:else if stacked}
				{const v = $derived(b.values[active.series])}
				<div class="tip-line tip-key">
					<span
						class="swatch"
						style:background={fill(active.series)}
					></span>
					{stack.series[active.series].label} · {format(v)}
					<!-- A share of a total that negatives took from would read wrong (past 100%, or below 0). -->
					{#if b.values.every((n) => n >= 0)}· {share(v, b.total)}{/if}
				</div>
				{#if holds(stack.series[active.series])}
					<div class="tip-note">{holds(stack.series[active.series])}</div>
				{/if}
				<div class="tip-note">
					{t('chart.total', { total: format(b.total) })}
				</div>
			{:else}
				<div class="tip-line">
					{format(b.values[active.series])}
				</div>
			{/if}
		</ChartTip>
	{/if}
	{#if described?.description}
		<p
			id={descId}
			class="sr-only"
		>
			{described.description}
		</p>
	{/if}
</figure>

<style>
	@layer reset, base, components;
	@layer components {
		.probe {
			position: absolute;
			visibility: hidden;
			pointer-events: none;
		}
		.axis-title {
			fill: var(--color-ink-soft);
			font-size: var(--text-xs);
		}
		/* Over the bars: a pointer on it still reaches the segment under it. */
		.cut-break {
			fill: none;
			stroke: var(--color-surface);
			stroke-width: 3;
			pointer-events: none;
		}
		.baseline {
			stroke: var(--color-line-strong);
			stroke-width: 1;
			pointer-events: none;
		}
		.seg {
			transition: opacity 120ms;
		}
		.seg.dim {
			opacity: 0.35;
		}
		.clickable {
			cursor: pointer;
		}
		.lines {
			pointer-events: none;
		}
		.point {
			stroke: var(--color-surface);
			stroke-width: 2;
		}
	}
</style>
