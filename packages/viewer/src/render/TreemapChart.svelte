<script
	lang="ts"
	module
>
	import type { Slice } from './PieChart.svelte';

	/** Describes a treemap's cell: a group's share, and the cells inside it where it has any (a folder's). */
	export interface TreemapNode extends Slice {
		children?: TreemapNode[];
	}
</script>

<script lang="ts">
	import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { MAX_SERIES } from '@arbitrary-ui/core/infer/bars';
	import { PointerTip, share } from './chart.svelte';
	import ChartCloseButton from './ChartCloseButton.svelte';
	import { textWidth } from './chart-rows.svelte';
	import ChartMenu from './ChartMenu.svelte';
	import ChartTip from './ChartTip.svelte';
	import type { MenuItem } from './menu';
	import { slotVar } from './palette';
	import './palette.css';

	/**
	 * Draws each cell as a rectangle sized by its share of the whole, the biggest first (squarified, so
	 * they stay near square): every cell however many, where a pie would fold the tail into "Other".
	 * The biggest take the palette's colours, the rest its neutral one. Cells with cells of their own
	 * (a tree's groups) show those inside them, under a strip with their name, and open on a click
	 * (Enter), a path above going back up. Right-click to take it along as a picture or its values as
	 * CSV; `menu` adds the caller's own lines above those.
	 */
	let {
		cells: given,
		title,
		menu: extra,
		onclose
	}: {
		cells: TreemapNode[];
		title: string;
		menu?: () => MenuItem[];
		/** Closes it, where the table opened it: a close button in its header. */
		onclose?: () => void;
	} = $props();

	let figure = $state<HTMLElement>();
	let width = $state(0);
	/** Holds a label, measured for the font the cells' words are drawn in. */
	let probe = $state<SVGTextElement>();
	/** Holds the groups opened, from the top: their labels, the last the one on show. */
	let path = $state<string[]>([]);

	/** Keeps the cells worth a rectangle (a positive amount), biggest first, at every level. */
	const tidy = (nodes: TreemapNode[]): TreemapNode[] =>
		nodes
			.filter((c) => Number.isFinite(c.value) && c.value > 0)
			.sort((a, b) => b.value - a.value)
			.map((c) => (c.children ? { ...c, children: tidy(c.children) } : c));
	const top = $derived(tidy(given));
	/** Tells whether there is anything to open: cells with cells of their own. */
	const nested = $derived(top.some((c) => c.children?.length));

	/** Lists the cells of the group on show, following `path` as far as it still leads. */
	const shown = $derived.by(() => {
		let level = top;
		for (const label of path) {
			const next = level.find((c) => c.label === label)?.children;
			if (!next?.length) break;
			level = next;
		}
		return level;
	});
	const total = $derived(shown.reduce((n, c) => n + c.value, 0));
	/** Sets the plot's height by its width: wide, but tall enough for the small cells to read. */
	const height = $derived(
		Math.round(Math.min(360, Math.max(220, width * 0.45)))
	);
	/** Sets the strip a group's name sits in, above the cells inside it. */
	const STRIP = 18;

	type Box = {
		cell: TreemapNode;
		/** Holds the index of the cell, or of the group it is inside, among those on show: its colour. */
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
		// Two levels: the cells on show, and inside each its own, drawn but not labelled.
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

	/** Gives the biggest cells a colour of their own each; the tail shares the neutral one. */
	const fill = (slot: number) =>
		`var(${slotVar(slot < MAX_SERIES - 1 ? slot : 'other')})`;

	const measure = $derived(textWidth(probe));
	/** Cuts `text` to fit `room` pixels, ending in `…` where it had to. */
	function fit(text: string, room: number): string {
		if (measure(text) <= room) return text;
		let lo = 0;
		let hi = text.length;
		while (lo < hi) {
			const mid = Math.ceil((lo + hi) / 2);
			if (measure(`${text.slice(0, mid)}…`) <= room) lo = mid;
			else hi = mid - 1;
		}
		return lo ? `${text.slice(0, lo)}…` : '';
	}
	/** Sets the room a cell needs before it shows its name, and before it shows its amount under it. */
	const NAME = { w: 36, h: 18 };
	const AMOUNT_H = 34;
	const PAD = 6;

	const pct = (v: number) => share(v, total);
	/** Opens a group on show: its cells take the whole plot. */
	const open = (cell: TreemapNode) => {
		if (cell.children?.length) path = [...path, cell.label];
	};

	/** Turns the cells on show into CSV: each one's name, amount and share of the whole. */
	const csvRows = () => [
		[t('chart.csvGroup'), t('chart.pieValue'), t('chart.pieShare')],
		...shown.map((c) => [c.label, c.value, pct(c.value)])
	];

	const tip = new PointerTip<Box>();
</script>

<figure
	class="au-treemap treemap"
	bind:this={figure}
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
				{@const group = !b.inner && !!b.cell.children?.length}
				{@const pad = b.inner ? PAD - 2 : PAD}
				{@const name =
					b.w >= NAME.w && b.h >= NAME.h
						? fit(b.cell.label, b.w - pad * 2)
						: ''}
				<!-- A group's strip names it and, where there's room, says its amount after the name. -->
				{@const stripAmount =
					group
					&& name === b.cell.label
					&& measure(`${name} · ${b.cell.display}`) <= b.w - pad * 2}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<g
					class="cell"
					class:inner={b.inner}
					class:group
					class:dim={tip.active !== undefined && tip.active.slot !== b.slot}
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
							class="name"
							class:on-light={group}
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
			{@const c = tip.active.cell}
			{@const of = tip.active.inner ? shown[tip.active.slot] : undefined}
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
				font-weight: 500;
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
			/* A group is a light frame of its colour around its cells, which take the full colour, a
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
		/* White on the palette's colours, a faint dark edge so it reads on the light ones too. */
		.name,
		.amount {
			fill: #fff;
			paint-order: stroke;
			stroke: rgb(0 0 0 / 0.25);
			stroke-width: 2px;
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
	}
</style>
