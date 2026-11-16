<script lang="ts">
	import { t as appWords } from '@arbitrary-ui/core/i18n/language.svelte';
	import { copyText } from '@arbitrary-ui/viewer/render/clipboard';
	import ContextMenu from '@arbitrary-ui/viewer/render/ContextMenu.svelte';
	import { downloadFile } from '@arbitrary-ui/viewer/render/download';
	import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
	import IconArrowDown from '~icons/lucide/arrow-down';
	import IconArrowLeft from '~icons/lucide/arrow-left';
	import IconArrowRight from '~icons/lucide/arrow-right';
	import IconArrowUp from '~icons/lucide/arrow-up';
	import IconCopy from '~icons/lucide/copy';
	import IconDownload from '~icons/lucide/download';
	import type { Direction, Flowchart } from './flowchart';
	import {
		placeFlowchart,
		type Measured,
		type PlacedNode,
		type Spacing
	} from './layout';
	import { t } from './i18n/index';
	import { svgFile } from './svg-file';

	/**
	 * A flowchart drawn in the viewer's colours: dagre places it, SVG draws it, the page's font
	 * sizes its text. Its words stay text, for search and copying. Right-click to lay it out
	 * another way, show its code, or take it along as SVG.
	 */
	let { chart }: { chart: Flowchart } = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();

	let direction = $state<Direction>();
	let spacing = $state<Spacing>('normal');
	let curved = $state(true);
	let labels = $state(true);
	let codeShown = $state(false);
	let menu = $state<{ x: number; y: number }>();

	/** The block's code, under the chart while the reader asks for it (the figure hides it otherwise). */
	$effect(() => {
		svg?.closest('figure')?.toggleAttribute('data-drawn', !codeShown);
	});

	const DIRECTIONS: [Direction, typeof IconArrowDown][] = [
		['TB', IconArrowDown],
		['LR', IconArrowRight],
		['BT', IconArrowUp],
		['RL', IconArrowLeft]
	];

	function menuItems(): MenuItem[] {
		const now = direction ?? chart.direction;
		return [
			{
				label: t('diagrams.direction'),
				options: DIRECTIONS.map(([d, icon]) => ({
					label: t('diagrams.towards', { direction: d }),
					icon,
					checked: d === now,
					onclick: () => (direction = d)
				}))
			},
			{
				label: t('diagrams.spacing'),
				options: (['compact', 'normal', 'roomy'] as const).map((s) => ({
					label: t('diagrams.spacingOf', { spacing: s }),
					checked: s === spacing,
					onclick: () => (spacing = s)
				}))
			},
			{
				label: t('diagrams.lines'),
				options: [true, false].map((c) => ({
					label: c ? t('diagrams.curved') : t('diagrams.straight'),
					checked: c === curved,
					onclick: () => (curved = c)
				}))
			},
			{
				label: t('diagrams.lineLabels'),
				checked: labels,
				keepOpen: true,
				onclick: () => (labels = !labels)
			},
			{
				label: t('diagrams.showCode'),
				checked: codeShown,
				keepOpen: true,
				onclick: () => (codeShown = !codeShown)
			},
			{ separator: true },
			{
				label: 'SVG',
				options: [
					{
						label: appWords('common.copy'),
						icon: IconCopy,
						onclick: () => svg && void copyText(svgFile(svg), svg)
					},
					{
						label: appWords('menu.download'),
						icon: IconDownload,
						onclick: () =>
							svg
							&& downloadFile('flowchart.svg', svgFile(svg), 'image/svg+xml')
					}
				]
			}
		];
	}

	/** Longest a line of a label runs before it wraps, as Mermaid wraps. */
	const WRAP = 220;
	const LINE = 1.3;

	/** A text's lines and size in the page's font, once the chart is in the page to read it from. */
	const measure = $derived.by(() => {
		if (!svg) return undefined;
		const style = getComputedStyle(svg);
		const ctx = document.createElement('canvas').getContext('2d')!;
		ctx.font = `${style.fontSize} ${style.fontFamily}`;
		const size = parseFloat(style.fontSize);
		return (text: string): Measured => {
			const lines = text.split('\n').flatMap((line) => wrap(ctx, line, WRAP));
			return {
				lines,
				width: Math.max(...lines.map((l) => ctx.measureText(l).width)),
				height: lines.length * size * LINE
			};
		};
	});

	const placed = $derived(
		measure
			&& placeFlowchart(chart, measure, {
				direction,
				spacing,
				labels
			})
	);

	function wrap(ctx: CanvasRenderingContext2D, line: string, max: number) {
		const out: string[] = [];
		let current = '';
		for (const word of line.split(/\s+/)) {
			const next = current ? `${current} ${word}` : word;
			if (current && ctx.measureText(next).width > max) {
				out.push(current);
				current = word;
			} else current = next;
		}
		out.push(current);
		return out;
	}

	/** The outline of a node's shape, around its centre. */
	function outline(n: PlacedNode): string {
		const w = n.width / 2;
		const h = n.height / 2;
		const s = h / 2;
		switch (n.shape) {
			case 'rhombus':
				return `M0,${-h} L${w},0 L0,${h} L${-w},0 Z`;
			case 'hexagon':
				return `M${-w + s},${-h} L${w - s},${-h} L${w},0 L${w - s},${h} L${-w + s},${h} L${-w},0 Z`;
			case 'parallelogram':
				return `M${-w + s},${-h} L${w},${-h} L${w - s},${h} L${-w},${h} Z`;
			case 'parallelogram-alt':
				return `M${-w},${-h} L${w - s},${-h} L${w},${h} L${-w + s},${h} Z`;
			case 'trapezoid':
				return `M${-w + s},${-h} L${w - s},${-h} L${w},${h} L${-w},${h} Z`;
			case 'trapezoid-alt':
				return `M${-w},${-h} L${w},${-h} L${w - s},${h} L${-w + s},${h} Z`;
			case 'asymmetric':
				return `M${-w},${-h} L${w},${-h} L${w},${h} L${-w},${h} L${-w + s},0 Z`;
			default:
				return '';
		}
	}

	/** A box's corner radius: rounded more, a stadium's ends whole half-circles. */
	function corner(n: PlacedNode): number {
		if (n.shape === 'stadium') return n.height / 2;
		return n.shape === 'round' ? 8 : 3;
	}

	/** An edge's line through its points, smoothed at each bend. */
	function line(points: { x: number; y: number }[]): string {
		if (points.length < 3 || !curved)
			return points.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
		let d = `M${points[0].x},${points[0].y}`;
		for (let i = 1; i < points.length - 1; i++) {
			const p = points[i];
			const next = points[i + 1];
			const mx = i === points.length - 2 ? next.x : (p.x + next.x) / 2;
			const my = i === points.length - 2 ? next.y : (p.y + next.y) / 2;
			d += ` Q${p.x},${p.y} ${mx},${my}`;
		}
		return d;
	}

	const marker = (end: string, side: 'start' | 'end') =>
		end === 'none' ? undefined : `url(#${uid}-${end}-${side})`;
</script>

{#snippet lines(text: string[])}
	<!-- Centred on the point it's drawn at, a line under the last. -->
	<text y={`${-((text.length - 1) * LINE) / 2}em`}>
		{#each text as l, k (k)}
			<tspan
				x="0"
				dy={k ? `${LINE}em` : undefined}>{l}</tspan
			>
		{/each}
	</text>
{/snippet}

<div
	class="flowchart"
	role="presentation"
	oncontextmenu={(e) => {
		e.preventDefault();
		menu = { x: e.clientX, y: e.clientY };
	}}
>
	<svg
		bind:this={svg}
		role="img"
		aria-label={t('diagrams.flowchart', {
			count: chart.nodes.length,
			n: String(chart.nodes.length)
		})}
		width={placed?.width ?? 0}
		height={placed?.height ?? 0}
		viewBox="0 0 {placed?.width ?? 0} {placed?.height ?? 0}"
	>
		<defs>
			{#each ['start', 'end'] as side (side)}
				<marker
					id="{uid}-arrow-{side}"
					viewBox="0 0 10 10"
					refX={side === 'end' ? 9 : 1}
					refY="5"
					markerWidth="7"
					markerHeight="7"
					orient={side === 'end' ? 'auto' : 'auto-start-reverse'}
				>
					<path
						d="M0,0 L10,5 L0,10 Z"
						class="head"
					/>
				</marker>
				<marker
					id="{uid}-circle-{side}"
					viewBox="0 0 10 10"
					refX="5"
					refY="5"
					markerWidth="7"
					markerHeight="7"
				>
					<circle
						cx="5"
						cy="5"
						r="4"
						class="head"
					/>
				</marker>
				<marker
					id="{uid}-cross-{side}"
					viewBox="0 0 10 10"
					refX="5"
					refY="5"
					markerWidth="8"
					markerHeight="8"
				>
					<path
						d="M1,1 L9,9 M9,1 L1,9"
						class="cross"
					/>
				</marker>
			{/each}
		</defs>
		{#if placed}
			{#each placed.clusters as c (c.id)}
				<g class="cluster">
					<rect
						x={c.x}
						y={c.y}
						width={c.width}
						height={c.height}
						rx="6"
					/>
					<text
						x={c.x + c.width / 2}
						y={c.y + 16}>{c.title}</text
					>
				</g>
			{/each}
			{#each placed.edges as e, i (i)}
				{#if e.line !== 'invisible'}
					<path
						class="edge {e.line}"
						d={line(e.points)}
						marker-start={marker(e.start, 'start')}
						marker-end={marker(e.end, 'end')}
					/>
				{/if}
			{/each}
			{#each placed.nodes as n (n.id)}
				<g
					class="node {n.shape}"
					transform="translate({n.x},{n.y})"
				>
					{#if n.shape === 'circle' || n.shape === 'double-circle'}
						<circle r={n.width / 2} />
						{#if n.shape === 'double-circle'}
							<circle r={n.width / 2 - 5} />
						{/if}
					{:else if n.shape === 'cylinder'}
						<path
							d="M{-n.width / 2},{-n.height / 2 + 7} a{n.width
								/ 2},7 0 0,0 {n.width},0 a{n.width
								/ 2},7 0 0,0 {-n.width},0 v{n.height - 14} a{n.width
								/ 2},7 0 0,0 {n.width},0 v{-(n.height - 14)}"
						/>
					{:else if outline(n)}
						<path d={outline(n)} />
					{:else}
						<rect
							x={-n.width / 2}
							y={-n.height / 2}
							width={n.width}
							height={n.height}
							rx={corner(n)}
						/>
						{#if n.shape === 'subroutine'}
							<path
								d="M{-n.width / 2 + 8},{-n.height / 2} v{n.height} M{n.width / 2
									- 8},{-n.height / 2} v{n.height}"
							/>
						{/if}
					{/if}
					{@render lines(n.text.lines)}
				</g>
			{/each}
			{#each placed.edges as e, i (i)}
				{#if e.text}
					<g
						class="edge-label"
						transform="translate({e.text.x},{e.text.y})"
					>
						<rect
							x={-e.text.width / 2 - 4}
							y={-e.text.height / 2 - 2}
							width={e.text.width + 8}
							height={e.text.height + 4}
							rx="3"
						/>
						{@render lines(e.text.lines)}
					</g>
				{/if}
			{/each}
		{/if}
	</svg>
</div>
{#if menu}
	<ContextMenu
		x={menu.x}
		y={menu.y}
		items={menuItems()}
		onclose={() => (menu = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.flowchart {
			overflow-x: auto;
		}
		svg {
			display: block;
			max-width: 100%;
			height: auto;
			margin-inline: auto;
			font-size: var(--text-sm);
		}
		text {
			fill: var(--color-ink);
			text-anchor: middle;
			dominant-baseline: central;
		}
		.node :is(rect, path, circle) {
			fill: var(--color-surface);
			stroke: var(--color-line-strong);
			stroke-width: 1.25;
		}
		.cluster rect {
			fill: var(--color-subtle);
			stroke: var(--color-line);
		}
		.cluster text {
			fill: var(--color-muted);
			font-size: var(--text-xs);
		}
		.edge {
			fill: none;
			stroke: var(--color-muted);
			stroke-width: 1.5;
		}
		.edge.dotted {
			stroke-dasharray: 3 4;
		}
		.edge.thick {
			stroke-width: 3;
		}
		.head {
			fill: var(--color-muted);
		}
		.cross {
			stroke: var(--color-muted);
			stroke-width: 2;
		}
		.edge-label rect {
			fill: var(--color-canvas);
		}
		.edge-label text {
			fill: var(--color-ink-soft);
		}
	}
</style>
