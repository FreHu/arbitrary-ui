<script lang="ts">
	import ChartCloseButton from '../charts/ChartCloseButton.svelte';
	import type { Graph } from '@arbitrary-ui/core/infer/shapes/graph';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { extent } from '@arbitrary-ui/core/infer/guards';
	import { fitCanvas, watchSize } from '../canvas';
	import { PointerTip } from '../charts/chart.svelte';
	import ChartTip from '../charts/ChartTip.svelte';
	import ChartLegend from '../charts/ChartLegend.svelte';
	import { countFormatter, settings } from '../context';
	import { canvasPng, pngItem } from '../charts/chart-image';
	import {
		LAYOUT_MAX_NODES,
		layoutsOf,
		place,
		slotColor,
		type GraphLayout
	} from './graph-layout';
	import { csvItem, headedRows } from '../charts/csv-item';
	import { openAt, type MenuItem } from '../menu';
	import { SELECT } from '../table/table-view';
	import { tooltip } from '../tooltip.svelte.ts';
	import PointerMenu from '../PointerMenu.svelte';
	import { overlaps, type Box } from '../charts/point-labels';

	let {
		graph: given,
		title,
		fromOptions = [],
		from = $bindable(),
		toOptions = [],
		to = $bindable(),
		onclose
	}: {
		/** Holds the graph; undefined where the two columns picked link too few values to draw. */
		graph: Graph | undefined;
		/** Names a graph made from a table's columns. */
		title?: string;
		/** Lists the columns its links can start at; none but the one it has, no choice is offered. */
		fromOptions?: { key: string; label: string }[];
		from?: string;
		/** Lists the columns its links can end at; none but the one it has, no choice is offered. */
		toOptions?: { key: string; label: string }[];
		to?: string;
		onclose?: () => void;
	} = $props();

	const NONE: Graph = { nodes: [], edges: [], placed: false };
	const graph = $derived(given ?? NONE);
	/** Tells whether the drop-downs show: only where an end has another column to take. */
	const picks = $derived(fromOptions.length > 1 || toOptions.length > 1);
	const s = settings();
	const count = countFormatter();
	/** Holds the layout the reader picked from the menu; the graph's own first otherwise. */
	let layout = $state<GraphLayout>();
	const layouts = $derived(layoutsOf(graph));
	const placed = $derived(
		given
			&& place(graph, layout && layouts.includes(layout) ? layout : layouts[0])
	);
	let menu = $state<{ x: number; y: number }>();

	/** Renders the drawing as a PNG, on the page's background so it reads wherever it's pasted. */
	function png(): Promise<Blob> {
		const out = document.createElement('canvas');
		out.width = canvas!.width;
		out.height = canvas!.height;
		const g = out.getContext('2d')!;
		g.fillStyle = getComputedStyle(canvas!).getPropertyValue('--color-surface');
		g.fillRect(0, 0, out.width, out.height);
		g.drawImage(canvas!, 0, 0);
		return canvasPng(out);
	}

	const menuItems = (): MenuItem[] => [
		...(layouts.length > 1
			? [
					{
						label: t('chart.graphLayout'),
						options: layouts.map((l) => ({
							label: t('chart.layoutOf', { layout: l }),
							title: t('chart.layoutTitle', { layout: l }),
							checked: l === (layout ?? layouts[0]),
							onclick: () => (layout = l)
						}))
					},
					{ separator: true as const }
				]
			: []),
		pngItem(png, title || 'graph', canvas),
		csvItem(title || 'graph', csvRows)
	];

	/** Turns its links into CSV: where each goes from and to, and the rows it stands for when merged. */
	const csvRows = () =>
		headedRows(
			[
				t('common.from'),
				t('common.to'),
				...(graph.weights ? [t('common.items')] : [])
			],
			graph.edges,
			([a, b], i) => [
				nameOfId(a),
				nameOfId(b),
				...(graph.weights ? [graph.weights[i]] : [])
			]
		);
	const names = $derived(
		new Map(graph.nodes.map((n) => [n.id, n.label ?? String(n.id)]))
	);
	const nameOfId = (id: string | number) => names.get(id) ?? String(id);
	const MAX_H = 520;
	const PAD = 10;

	let box = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	let width = $state(0);
	/** Gets bumped when the size or theme changes, so the drawing follows. */
	let redraw = $state(0);

	/** Sets one scale for both axes, so distances aren't stretched. */
	const view = $derived.by(() => {
		if (!placed || !width) return undefined;
		const { x0, y0, w, h } = placed.bounds;
		const k = Math.min((width - 2 * PAD) / w, (MAX_H - 2 * PAD) / h);
		return {
			k,
			x0,
			y0,
			height: Math.ceil(h * k + 2 * PAD)
		};
	});
	const px = (i: number) => PAD + (placed!.x[i] - view!.x0) * view!.k;
	const py = (i: number) => PAD + (placed!.y[i] - view!.y0) * view!.k;

	/** Dots shrink as they crowd; better connected ones grow, by area. */
	const radii = $derived.by(() => {
		if (!placed || !view) return new Float32Array();
		const n = placed.x.length;
		const base = Math.max(
			1.5,
			Math.min(4, Math.sqrt((width * view.height) / n) / 6)
		);
		const top = Math.max(1, ...placed.weight);
		return Float32Array.from(
			placed.weight,
			(w) => base * (1 + Math.sqrt(w / top))
		);
	});

	$effect(() => {
		if (box) return watchSize(box, () => redraw++);
	});

	$effect(() => {
		void redraw;
		if (!canvas || !placed || !view || !fitCanvas(canvas)) return;
		const g = canvas.getContext('2d')!;
		const css = getComputedStyle(canvas);
		const dpr = canvas.width / canvas.clientWidth;
		g.setTransform(dpr, 0, 0, dpr, 0, 0);
		g.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
		const { edges, slot } = placed;
		g.strokeStyle = css.getPropertyValue('--graph-edge');
		g.globalAlpha = edges.length / 2 > 2000 ? 0.15 : 0.5;
		const weights = graph.weights;
		const top = (weights && extent(weights)?.max) ?? 1;
		// Merged rows: an edge's width grows with how many it stands for, by area.
		// One row per edge, as in a tree, merges nothing and stays thin.
		if (weights && top > 1) {
			for (let i = 0; i < edges.length; i += 2) {
				g.lineWidth = 0.5 + 3.5 * Math.sqrt(weights[i / 2] / top);
				g.beginPath();
				g.moveTo(px(edges[i]), py(edges[i]));
				g.lineTo(px(edges[i + 1]), py(edges[i + 1]));
				g.stroke();
			}
		} else {
			g.lineWidth = 0.75;
			g.beginPath();
			for (let i = 0; i < edges.length; i += 2) {
				g.moveTo(px(edges[i]), py(edges[i]));
				g.lineTo(px(edges[i + 1]), py(edges[i + 1]));
			}
			g.stroke();
		}
		g.globalAlpha = 1;
		g.strokeStyle = css.getPropertyValue('--graph-ring');
		g.lineWidth = 1;
		for (let i = 0; i < placed.x.length; i++) {
			g.fillStyle = css.getPropertyValue(
				slotColor(slot[i], placed.legend.length)
			);
			g.beginPath();
			g.arc(px(i), py(i), radii[i], 0, Math.PI * 2);
			g.fill();
			g.stroke();
		}
		drawArrows(g, css);
		drawLabels(g, css);
	});

	/** One-way links get a head where they arrive; links travelled both ways get none. */
	function drawArrows(g: CanvasRenderingContext2D, css: CSSStyleDeclaration) {
		const oneWay = graph.oneWay;
		// A tree's layout already says which way: every child sits below its parent.
		if (!oneWay || !placed || graph.tree) return;
		g.fillStyle = css.getPropertyValue('--graph-edge');
		const { edges } = placed;
		for (let i = 0; i < edges.length; i += 2) {
			if (!oneWay[i / 2]) continue;
			const [a, b] = [edges[i], edges[i + 1]];
			const angle = Math.atan2(py(b) - py(a), px(b) - px(a));
			// The tip touches the target's rim, not its center.
			const tx = px(b) - Math.cos(angle) * (radii[b] + 1);
			const ty = py(b) - Math.sin(angle) * (radii[b] + 1);
			g.beginPath();
			g.moveTo(tx, ty);
			g.lineTo(tx - 7 * Math.cos(angle - 0.4), ty - 7 * Math.sin(angle - 0.4));
			g.lineTo(tx - 7 * Math.cos(angle + 0.4), ty - 7 * Math.sin(angle + 0.4));
			g.fill();
		}
	}

	/** Limits labels to the most that fit: the biggest nodes first, any that would overlap one already drawn skipped. */
	const MAX_LABELS = 40;
	function drawLabels(g: CanvasRenderingContext2D, css: CSSStyleDeclaration) {
		if (!placed) return;
		const order = Array.from(placed.x, (_, i) => i).sort(
			(a, b) => radii[b] - radii[a]
		);
		g.font = `11px ${css.fontFamily}`;
		g.textBaseline = 'middle';
		g.lineJoin = 'round';
		const taken: Box[] = [];
		let drawn = 0;
		for (const i of order) {
			if (drawn >= MAX_LABELS) break;
			const text = nameOf(i);
			const x = px(i) + radii[i] + 3;
			const y = py(i);
			const w = g.measureText(text).width;
			const spot: Box = { left: x, top: y - 7, right: x + w, bottom: y + 7 };
			if (spot.right > width || taken.some((t) => overlaps(spot, t))) continue;
			taken.push(spot);
			drawn++;
			// A halo in the background color keeps the text readable over edges.
			g.strokeStyle = css.getPropertyValue('--graph-ring');
			g.lineWidth = 3;
			g.strokeText(text, x, y);
			g.fillStyle = css.getPropertyValue('--graph-text');
			g.fillText(text, x, y);
		}
	}

	const tip = new PointerTip<number>();
	const active = $derived(tip.active);
	/** Finds the node under the pointer: the nearest one within its own radius and a few pixels. */
	function nodeAt(e: PointerEvent): number | undefined {
		if (!placed || !view || !box) return undefined;
		const r = box.getBoundingClientRect();
		const mx = e.clientX - r.left;
		const my = e.clientY - r.top;
		let best: number | undefined;
		let bestD = Infinity;
		for (let i = 0; i < placed.x.length; i++) {
			const d = Math.hypot(px(i) - mx, py(i) - my);
			if (d < bestD && d <= radii[i] + 4) {
				best = i;
				bestD = d;
			}
		}
		return best;
	}
	function hover(e: PointerEvent, kind: 'onpointermove' | 'onpointerdown') {
		const i = nodeAt(e);
		if (i === undefined) {
			if (e.pointerType !== 'touch' || kind === 'onpointerdown') tip.leave();
			return;
		}
		tip.on(i, false)[kind](e);
	}

	const groupLabel = $derived(
		graph.groupBy && keyLabel(graph.groupBy, s.format)
	);
	const nameOf = (i: number) => {
		const node = graph.nodes[i];
		return node.label ?? String(node.id);
	};
</script>

{#snippet ends(options: { key: string; label: string }[])}
	{#each options as o (o.key)}<option value={o.key}>{o.label}</option>{/each}
{/snippet}

<figure
	class="au-graph graph"
	aria-label={title}
	oncontextmenu={(e) => {
		if (!placed) return;
		menu = openAt(e);
	}}
>
	<figcaption class="chart-header caption">
		{#if picks}
			<!-- The drop-downs name the columns: the heading says only what it draws. -->
			<span class="chart-title">
				{t(graph.tree ? 'chart.treeName' : 'chart.graphName')}
			</span>
			<span class="wrap-together">
				<select
					bind:value={from}
					aria-label={t('chart.graphFrom')}
					{@attach tooltip(() => t('chart.graphFrom'))}
					class={SELECT}
				>
					{@render ends(fromOptions)}
				</select>
				→
				<select
					bind:value={to}
					aria-label={t('chart.graphTo')}
					{@attach tooltip(() => t('chart.graphTo'))}
					class={SELECT}
				>
					{@render ends(toOptions)}
				</select>
			</span>
		{:else if title}
			<span class="chart-title">{title}</span>
		{/if}
		{#if given}
			· {t('chart.graphSummary', {
				nodeCount: graph.nodes.length,
				nodes: count(graph.nodes.length),
				edgeCount: graph.edges.length,
				edges: count(graph.edges.length),
				colored: groupLabel ? 'yes' : 'no',
				group: groupLabel || ''
			})}
		{/if}
		{#if onclose}
			<ChartCloseButton
				title={title ?? ''}
				{onclose}
			/>
		{/if}
	</figcaption>
	{#if !given}
		<p class="note small-note">{t('chart.graphTooFew')}</p>
	{:else if !placed}
		<p class="note small-note">
			{t('chart.graphTooLarge', { n: count(LAYOUT_MAX_NODES) })}
		</p>
	{:else}
		<div
			bind:this={box}
			bind:clientWidth={width}
			class="chart-plot"
			style:height="{view?.height ?? 0}px"
			role="presentation"
			onpointermove={(e) => hover(e, 'onpointermove')}
			onpointerdown={(e) => hover(e, 'onpointerdown')}
			onpointerleave={() => tip.leave()}
		>
			<canvas
				bind:this={canvas}
				aria-hidden="true"
			></canvas>
			{#if active !== undefined && view}
				<ChartTip
					left={Math.min(px(active) + 10, width - 200)}
					top={Math.max(0, py(active) - 52)}
				>
					<div class="tip-head">
						{nameOf(active)}
					</div>
					<div class="tip-line">
						{#if groupLabel && graph.nodes[active].group !== undefined}
							{groupLabel} {graph.nodes[active].group} ·
						{/if}
						{t('chart.connections', {
							count: placed.degree[active],
							n: count(placed.degree[active])
						})}
						{#if graph.weights}
							· {t('count.items', {
								count: placed.weight[active],
								n: count(placed.weight[active])
							})}
						{/if}
					</div>
				</ChartTip>
			{/if}
		</div>
		{#if placed.legend.length > 1}
			<ChartLegend
				below
				items={[
					...placed.legend.map((l, i) => ({
						label: String(l.group),
						color: `var(${slotColor(i, placed.legend.length)})`,
						shape: 'dot' as const,
						count: count(l.count)
					})),
					...(placed.other
						? [
								{
									label: t('chart.other'),
									color: `var(${slotColor(placed.legend.length, placed.legend.length)})`,
									shape: 'dot' as const,
									count: count(placed.other)
								}
							]
						: [])
				]}
			/>
		{/if}
	{/if}
</figure>
<PointerMenu
	bind:at={menu}
	items={menuItems}
/>

<style>
	@layer reset, base, components;
	@layer components {
		.graph {
			position: relative;
			--graph-edge: var(--color-muted);
			--graph-ring: var(--cat-surface);
			--graph-text: var(--color-ink-soft);
		}
		.caption {
			margin-bottom: 0.25rem;
		}
		canvas {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
		}
	}
</style>
