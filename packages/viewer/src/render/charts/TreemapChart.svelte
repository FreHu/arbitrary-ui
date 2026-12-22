<script
	lang="ts"
	module
>
	import type { TreemapNode as Cell } from './treemap-cells';

	/** Describes a treemap's cell, for callers that build them. */
	export type TreemapNode = Cell;
</script>

<script lang="ts">
	import { cutText } from '@arbitrary-ui/core/infer/shorten';
	import { shareRows } from './csv-item';
	import { cellsAt, tidyCells } from './treemap-cells';
	import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PointerTip, share } from './chart.svelte';
	import ChartCloseButton from './ChartCloseButton.svelte';
	import { textWidth } from './chart-rows.svelte';
	import ChartMenu from './ChartMenu.svelte';
	import ChartTip from './ChartTip.svelte';
	import type { MenuItem } from '../menu';
	import { seriesVar, tailStart } from './palette';
	import '../palette.css';

	/**
	 * Draws each cell as a rectangle sized by its share of the whole, the biggest first (squarified, so
	 * they stay near square): every cell however many, where a pie would fold the tail into "Other".
	 * The biggest take the palette's colors, the rest its neutral one. Cells with cells of their own
	 * (a tree's groups) show those inside them, under a strip with their name, and open on a click
	 * (Enter), a path above going back up. Right-click to take it along as an image or its values as
	 * CSV; `menu` adds the caller's own lines above those.
	 */
	let {
		cells: given,
		title,
		menu: extra,
		onclose,
		onpick
	}: {
		cells: TreemapNode[];
		title: string;
		menu?: () => MenuItem[];
		/** Closes it, where the table opened it: a close button in its header. */
		onclose?: () => void;
		/** Filters the table to the rows behind the clicked leaf cell. */
		onpick?: (cell: TreemapNode) => void;
	} = $props();

	let figure = $state<HTMLElement>();
	let width = $state(0);
	/** Holds a label, measured for the font the cells' words are drawn in. */
	let probe = $state<SVGTextElement>();
	/** Holds the groups opened, from the top: their labels, the last the one on show. */
	let path = $state<string[]>([]);

	const top = $derived(tidyCells(given));
	/** Tells whether there is anything to open: cells with cells of their own. */
	const nested = $derived(top.some((c) => c.children?.length));

	/** Lists the cells of the group on show, following `path` as far as it still leads. */
	const shown = $derived(cellsAt(top, path));
	const total = $derived(shown.reduce((n, c) => n + c.value, 0));
	/** Sets the plot's height by its width: wide, but tall enough for the small cells to read. */
	const height = $derived(
		Math.round(Math.min(360, Math.max(220, width * 0.45)))
	);
	/** Sets the strip a group's name sits in, above the cells inside it. */
	const STRIP = 18;

	type Box = {
		cell: TreemapNode;
		/** Holds the index of the cell, or of the group it is inside, among those on show: its color. */
		slot: number;
		inner: boolean;
		x: number;
		y: number;
		w: number;
		h: number;
	};
	const boxes = $derived.by((): Box[] => {
		if (!width) return [];
		type Node = { cell?: TreemapNode; children?: Node[] };
		// Two levels: the cells on show, and inside each its own, drawn but not labeled.
		const root = hierarchy<Node>({
			children: shown.map((cell) => ({
				cell,
				...(cell.children?.length && {
					children: cell.children.map((c) => ({ cell: c }))
				})
			}))
		}).sum((d) => (d.children ? 0 : (d.cell?.value ?? 0)));
		const laid = treemap<Node>()
			.size([width, height])
			.paddingInner(2)
			.paddingTop((n) => (n.depth === 1 && n.children ? STRIP : 0))
			.paddingRight((n) => (n.depth === 1 && n.children ? 2 : 0))
			.paddingBottom((n) => (n.depth === 1 && n.children ? 2 : 0))
			.paddingLeft((n) => (n.depth === 1 && n.children ? 2 : 0))
			.tile(treemapSquarify)(root);
		const outer = laid.children ?? [];
		return outer.flatMap((o, slot) => [
			{
				cell: o.data.cell!,
				slot,
				inner: false,
				x: o.x0,
				y: o.y0,
				w: o.x1 - o.x0,
				h: o.y1 - o.y0
			},
			...(o.children ?? []).map((i) => ({
				cell: i.data.cell!,
				slot,
				inner: true,
				x: i.x0,
				y: i.y0,
				w: i.x1 - i.x0,
				h: i.y1 - i.y0
			}))
		]);
	});

	/** Gives the biggest cells a color of their own each; the tail shares the neutral one. */
	const fill = (slot: number) =>
		`var(${seriesVar(slot, tailStart(shown.length))})`;

	const measure = $derived(textWidth(probe));
	/** Cuts `text` to fit `room` pixels, ending in `…` where it had to. */
	function fit(text: string, room: number): string {
		if (measure(text) <= room) return text;
		let lo = 0;
		let hi = text.length;
		while (lo < hi) {
			const mid = Math.ceil((lo + hi) / 2);
			if (measure(`${cutText(text, mid)}…`) <= room) lo = mid;
			else hi = mid - 1;
		}
		return lo ? `${cutText(text, lo)}…` : '';
	}
	/** Sets the room a cell needs before it shows its name, and before it shows its amount under it. */
	const NAME = { w: 36, h: 18 };
	const AMOUNT_H = 34;
	const PAD = 6;

	const pct = (v: number) => share(v, total);
	/** Opens a group on show: its cells take the whole plot; a leaf filters when `onpick` is set. */
	const open = (cell: TreemapNode) => {
		if (cell.children?.length) path = [...path, cell.label];
		else onpick?.(cell);
	};

	/** Turns the cells on show into CSV: each one's name, amount and share of the whole. */
	const csvRows = () => shareRows(t('chart.csvGroup'), shown, pct);

	// A box holds its whole cell: its place and name tell it apart.
	const tip = new PointerTip<Box>(
		(b) => `${b.slot}:${b.inner ? 'in' : 'out'}:${b.cell.label}`
	);
</script>

<figure
	class="au-treemap treemap"
	bind:this={figure}
	{...tip.keys()}
>
	<figcaption class="chart-header header">
		<span class="chart-title title">{title}</span>
		{#if onclose}
			<ChartCloseButton
				{title}
				{onclose}
			/>
		{/if}
	</figcaption>
	{#if nested}
		<!-- Where the plot is in the tree: the top, then each group opened; a click goes back there. -->
		<nav
			class="au-treemap-path trail"
			aria-label={t('chart.treemapPath')}
		>
			<button
				class="step"
				aria-current={path.length ? undefined : 'location'}
				onclick={() => (path = [])}
			>
				{t('chart.treemapTop')}
			</button>
			{#each path as label, i (i)}
				<span
					class="sep"
					aria-hidden="true"
				>
					›
				</span>
				<button
					class="step"
					aria-current={i === path.length - 1 ? 'location' : undefined}
					onclick={() => (path = path.slice(0, i + 1))}
				>
					{label}
				</button>
			{/each}
		</nav>
	{/if}
	<div
		class="plot"
		bind:this={tip.box}
		bind:clientWidth={width}
	>
		<svg
			viewBox="0 0 {width || 1} {height}"
			width={width || undefined}
			{height}
			role="img"
			aria-label="{title}: {shown
				.map((c) => `${c.label} ${pct(c.value)}`)
				.join(', ')}"
		>
			<!-- Measures the cells' words in the font they are drawn in; never shown. -->
			<text
				bind:this={probe}
				class="name"
				visibility="hidden"
				aria-hidden="true"
			>
				M
			</text>
			{#each boxes as b, i (i)}
				{const group = $derived(!b.inner && !!b.cell.children?.length)}
				{const pad = $derived(b.inner ? PAD - 2 : PAD)}
				{const name = $derived(
					b.w >= NAME.w && b.h >= NAME.h ? fit(b.cell.label, b.w - pad * 2) : ''
				)}
				<!-- A group's strip names it and, where there's room, says its amount after the name. -->
				{const stripAmount = $derived(
					group
						&& name === b.cell.label
						&& measure(`${name} · ${b.cell.display}`) <= b.w - pad * 2
				)}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<g
					class={[
						'cell',
						{
							inner: b.inner,
							group,
							clickable: !group && !!onpick,
							dim: tip.active !== undefined && tip.active.slot !== b.slot
						}
					]}
					style:--tile={fill(b.slot)}
					role={group ? 'button' : 'presentation'}
					tabindex={group ? 0 : undefined}
					aria-label={group
						? t('chart.treemapOpen', { name: b.cell.label })
						: undefined}
					onclick={() => open(b.inner ? shown[b.slot] : b.cell)}
					onkeydown={(e) => {
						if (group && (e.key === 'Enter' || e.key === ' ')) {
							e.preventDefault();
							open(b.cell);
						}
					}}
					{...tip.on(b)}
				>
					<rect
						x={b.x}
						y={b.y}
						width={b.w}
						height={b.h}
						rx={b.inner ? 2 : 3}
						fill={fill(b.slot)}
					/>
					{#if name}
						<text
							class={['name', { 'on-light': group }]}
							x={b.x + pad}
							y={b.y + (group ? 13 : pad + 11)}
						>
							{name}{#if stripAmount}<tspan class="amount">
									{` · ${b.cell.display}`}
								</tspan>{/if}
						</text>
						<!-- Whole or not at all: a cut amount ("$33…") reads as a smaller one. -->
						{#if !group && b.h >= AMOUNT_H && measure(b.cell.display) <= b.w - pad * 2}
							<text
								class="amount"
								x={b.x + pad}
								y={b.y + pad + 26}
							>
								{b.cell.display}
							</text>
						{/if}
					{/if}
				</g>
			{/each}
		</svg>
		{#if tip.active !== undefined && tip.at}
			{const c = $derived(tip.active.cell)}
			{const of = $derived(
				tip.active.inner ? shown[tip.active.slot] : undefined
			)}
			<ChartTip
				left={tip.at.x + 12}
				top={tip.at.y + 12}
			>
				<div class="tip-head">
					{of ? `${of.label} › ${c.label}` : c.label}
				</div>
				<div class="tip-line">{c.display} · {pct(c.value)}</div>
			</ChartTip>
		{/if}
	</div>
</figure>
<ChartMenu
	for={figure}
	{title}
	rows={csvRows}
	items={() => [...(extra?.() ?? [])]}
/>

<style>
	@layer reset, base, components;
	@layer components {
		.treemap {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			min-width: 0;
		}
		.header {
			display: flex;
			align-items: center;
			gap: 0.5rem;
		}
		.title {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.trail {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.step {
			color: var(--color-link, var(--color-accent));
			&[aria-current] {
				color: var(--color-ink);
				font-weight: var(--weight-medium);
			}
		}
		.plot {
			position: relative;
			width: 100%;
		}
		svg {
			display: block;
		}
		.cell {
			transition: opacity 120ms;
			outline: none;
			&.dim {
				opacity: 0.35;
			}
			&.group {
				cursor: pointer;
			}
			/* A group is a light frame of its color around its cells, which take the full color, a
			   thin line of the page between them. */
			&.group rect {
				fill-opacity: 0.3;
			}
			&.inner rect {
				stroke: var(--cat-surface);
				stroke-width: 1px;
			}
			&.group:focus-visible rect {
				stroke: var(--color-ink);
				stroke-width: 2px;
			}
		}
		/* White on a dark cell, black on a light one, by the cell's own color in whatever theme:
		   the one of the two that reaches 4.5:1. */
		.name,
		.amount {
			fill: oklch(from var(--tile) clamp(0, (0.57 - l) * 1000, 1) 0 0);
			font-size: 11px;
			pointer-events: none;
		}
		.name {
			font-weight: 600;
		}
		/* A group's strip is its light frame: the page's ink, no edge. */
		.name.on-light,
		.name.on-light .amount {
			fill: var(--color-ink);
			stroke: none;
		}
		.name.on-light .amount {
			font-weight: 400;
		}
		.amount {
			font-variant-numeric: tabular-nums;
		}
		.clickable {
			cursor: pointer;
		}
	}
</style>
