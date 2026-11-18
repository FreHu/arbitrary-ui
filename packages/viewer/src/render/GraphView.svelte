<script lang="ts">
	import { inBackground } from './in-background';
	import ChartCloseButton from './ChartCloseButton.svelte';
	import type { Graph } from '@arbitrary-ui/core/infer/graph';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { extent } from '@arbitrary-ui/core/infer/guards';
	import { fitCanvas, watchSize } from './canvas';
	import { PointerTip } from './chart.svelte';
	import ChartTip from './ChartTip.svelte';
	import { copyImage } from './clipboard';
	import { countFormatter, settings } from './context';
	import { downloadFile } from './download';
	import {
		LAYOUT_MAX_NODES,
		layoutsOf,
		place,
		slotColour,
		type GraphLayout
	} from './graph-layout';
	import { csvItem } from './csv-item';
	import { openAt, takeAlong, type MenuItem } from './menu';
	import PointerMenu from './PointerMenu.svelte';

	let {
		graph,
		title,
		onclose
	}: {
		graph: Graph;
		/** Names a graph made from a table's columns. */
		title?: string;
		onclose?: () => void;
	} = $props();

	const s = settings();
	const count = countFormatter();
	/** The layout the reader picked from the menu; the graph's own first otherwise. */
	let layout = $state<GraphLayout>();
	const layouts = $derived(layoutsOf(graph));
	const placed = $derived(
		place(graph, layout && layouts.includes(layout) ? layout : layouts[0])
	);
	let menu = $state<{ x: number; y: number }>();

	/** The drawing as a PNG, on the page's background so it reads wherever it's pasted. */
	function png(): Promise<Blob> {
		const out = document.createElement('canvas');
		out.width = canvas!.width;
		out.height = canvas!.height;
		const g = out.getContext('2d')!;
		g.fillStyle = getComputedStyle(canvas!).getPropertyValue('--color-surface');
		g.fillRect(0, 0, out.width, out.height);
		g.drawImage(canvas!, 0, 0);
		return new Promise((done, fail) =>
			out.toBlob(
				(b) => (b ? done(b) : fail(new Error('No image'))),
				'image/png'
			)
		);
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
		takeAlong(
			t('chart.image'),
			() => {
				copyImage(png(), canvas);
			},
			() =>
				inBackground(
					png().then((b) =>
						downloadFile(`${title || 'graph'}.png`, b, 'image/png')
					),
					canvas
				)
		),
		csvItem(title || 'graph', csvRows)
	];

	/** Its links as CSV: where each goes from and to, and the rows it stands for when merged. */
	const csvRows = () => [
		[
			t('chart.csvFrom'),
			t('chart.csvTo'),
			...(graph.weights ? [t('chart.csvRows')] : [])
		],
		...graph.edges.map(([a, b], i) => [
			nameOfId(a),
			nameOfId(b),
			...(graph.weights ? [graph.weights[i]] : [])
		])
	];
	const names = $derived(
		new Map(graph.nodes.map((n) => [n.id, n.label ?? String(n.id)]))
	);
	const nameOfId = (id: string | number) => names.get(id) ?? String(id);
	const MAX_H = 520;
	const PAD = 10;

	let box = $state<HTMLElement>();
	let canvas = $state<HTMLCanvasElement>();
	let width = $state(0);
	/** Bumped when the size or theme changes, so the drawing follows. */
	let redraw = $state(0);

	/** One scale for both axes, so distances aren't stretched. */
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
			g.fillStyle = css.getPropertyValue(slotColour(slot[i]));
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
			// The tip touches the target's rim, not its centre.
			const tx = px(b) - Math.cos(angle) * (radii[b] + 1);
			const ty = py(b) - Math.sin(angle) * (radii[b] + 1);
			g.beginPath();
			g.moveTo(tx, ty);
			g.lineTo(tx - 7 * Math.cos(angle - 0.4), ty - 7 * Math.sin(angle - 0.4));
			g.lineTo(tx - 7 * Math.cos(angle + 0.4), ty - 7 * Math.sin(angle + 0.4));
			g.fill();
		}
	}

	/** Most labels that fit: the biggest nodes first, any that would overlap one already drawn skipped. */
	const MAX_LABELS = 40;
	function drawLabels(g: CanvasRenderingContext2D, css: CSSStyleDeclaration) {
		if (!placed) return;
		const order = Array.from(placed.x, (_, i) => i).sort(
			(a, b) => radii[b] - radii[a]
		);
		g.font = `11px ${css.fontFamily}`;
		g.textBaseline = 'middle';
		g.lineJoin = 'round';
		const taken: [number, number, number, number][] = [];
		let drawn = 0;
		for (const i of order) {
			if (drawn >= MAX_LABELS) break;
			const text = nameOf(i);
			const x = px(i) + radii[i] + 3;
			const y = py(i);
			const w = g.measureText(text).width;
			const box: [number, number, number, number] = [x, y - 7, x + w, y + 7];
			if (box[2] > width) continue;
			if (
				taken.some(
					(t) =>
						box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]
				)
			)
				continue;
			taken.push(box);
			drawn++;
			// A halo in the background colour keeps the text readable over edges.
			g.strokeStyle = css.getPropertyValue('--graph-ring');
			g.lineWidth = 3;
			g.strokeText(text, x, y);
			g.fillStyle = css.getPropertyValue('--graph-text');
			g.fillText(text, x, y);
		}
	}

	const tip = new PointerTip<number>();
	const active = $derived(tip.active);
	/** The node under the pointer: the nearest one within its own radius and a few pixels. */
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

<figure
	class="au-graph graph"
	oncontextmenu={(e) => {
		if (!placed) return;
		menu = openAt(e);
	}}
>
	<figcaption class="chart-header caption">
		{#if title}<span class="chart-title">{title}</span>
			·{/if}
		{t('chart.graphSummary', {
			nodeCount: graph.nodes.length,
			nodes: count(graph.nodes.length),
			edgeCount: graph.edges.length,
			edges: count(graph.edges.length),
			weighted: graph.weights ? 'yes' : 'no',
			coloured: groupLabel ? 'yes' : 'no',
			group: groupLabel || ''
		})}
		{#if onclose}
			<ChartCloseButton
				title={title ?? ''}
				{onclose}
			/>
		{/if}
	</figcaption>
	{#if !placed}
		<p class="note">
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
							· {t('count.rows', {
								count: placed.weight[active],
								n: count(placed.weight[active])
							})}
						{/if}
					</div>
				</ChartTip>
			{/if}
		</div>
		{#if placed.legend.length > 1}
			<ul class="legend">
				{#each placed.legend as l, i (l.group)}
					<li class="legend-item">
						<span
							class="swatch dot"
							style:background="var({slotColour(i)})"
						></span>
						{l.group}
						<span class="count">{count(l.count)}</span>
					</li>
				{/each}
				{#if placed.other}
					<li class="legend-item">
						<span
							class="swatch dot"
							style:background="var(--cat-other)"
						></span>
						{t('chart.other')}
						<span class="count">{count(placed.other)}</span>
					</li>
				{/if}
			</ul>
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
		.note {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		canvas {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
		}
		.legend {
			max-width: 48rem;
			margin-top: 0.5rem;
			color: var(--color-muted);
		}
		.count {
			font-variant-numeric: tabular-nums;
		}
	}
</style>
