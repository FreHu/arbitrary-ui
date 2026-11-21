<script lang="ts">
	import type { Described } from './source-lines';
	import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
	import IconArrowDown from '~icons/lucide/arrow-down';
	import IconArrowLeft from '~icons/lucide/arrow-left';
	import IconArrowRight from '~icons/lucide/arrow-right';
	import IconArrowUp from '~icons/lucide/arrow-up';
	import Diagram from './Diagram.svelte';
	import type { Direction, Flowchart } from './flowchart';
	import { placeFlowchart, type PlacedNode, type Spacing } from './layout';
	import { t } from './i18n/index';
	import { measurer } from './measure';
	import TextLines from './TextLines.svelte';

	/**
	 * Draws a flowchart in the viewer's colours: dagre places it, SVG draws it, the page's font
	 * sizes its text. Its words stay text, for search and copying. Right-click to lay it out
	 * another way, show its code, or take it along as SVG.
	 */
	let {
		chart,
		label,
		described,
		file = 'flowchart.svg'
	}: {
		chart: Flowchart;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
		/** Says what it is, for screen readers, when it's not a flowchart: a state diagram drawn as one. */
		label?: string;
		/** Holds the name a download gets. */
		file?: string;
	} = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();

	let direction = $state<Direction>();
	let spacing = $state<Spacing>('normal');
	let curved = $state(true);
	let labels = $state(true);

	const placed = $derived(
		svg
			&& placeFlowchart(chart, measurer(svg), {
				direction,
				spacing,
				labels
			})
	);

	const DIRECTIONS: [Direction, typeof IconArrowDown][] = [
		['TB', IconArrowDown],
		['LR', IconArrowRight],
		['BT', IconArrowUp],
		['RL', IconArrowLeft]
	];

	function items(): MenuItem[] {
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
			}
		];
	}

	/** Returns the outline of a node's shape, around its centre. */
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

	/** Returns a box's corner radius: rounded more, a stadium's ends whole half-circles. */
	function corner(n: PlacedNode): number {
		if (n.shape === 'stadium') return n.height / 2;
		return n.shape === 'round' ? 8 : 3;
	}

	/** Returns an edge's line through its points, smoothed at each bend unless the reader asked for straight. */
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

<Diagram
	bind:svg
	{uid}
	{described}
	label={label
		?? t('diagrams.flowchart', {
			count: chart.nodes.length,
			n: String(chart.nodes.length)
		})}
	width={placed?.width ?? 0}
	height={placed?.height ?? 0}
	{file}
	{items}
>
	{#if placed}
		{#each placed.clusters as c (c.id)}
			<g class="cluster">
				<rect
					class="frame"
					x={c.x}
					y={c.y}
					width={c.width}
					height={c.height}
					rx="6"
				/>
				<text
					class="frame-title"
					x={c.x + c.width / 2}
					y={c.y + 16}
				>
					{c.title}
				</text>
			</g>
		{/each}
		{#each placed.edges as e, i (i)}
			{#if e.line !== 'invisible'}
				<path
					class="edge line {e.line}"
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
				{#if n.shape === 'start'}
					<circle
						class="dot"
						r={n.width / 2}
					/>
				{:else if n.shape === 'end'}
					<circle
						class="box"
						r={n.width / 2}
					/>
					<circle
						class="dot"
						r={n.width / 2 - 4}
					/>
				{:else if n.shape === 'fork'}
					<rect
						class="dot"
						x={-n.width / 2}
						y={-n.height / 2}
						width={n.width}
						height={n.height}
						rx="2"
					/>
				{:else if n.shape === 'note'}
					<rect
						class="note"
						x={-n.width / 2}
						y={-n.height / 2}
						width={n.width}
						height={n.height}
						rx="2"
					/>
				{:else if n.shape === 'circle' || n.shape === 'double-circle'}
					<circle
						class="box"
						r={n.width / 2}
					/>
					{#if n.shape === 'double-circle'}
						<circle
							class="box"
							r={n.width / 2 - 5}
						/>
					{/if}
				{:else if n.shape === 'cylinder'}
					<path
						class="box"
						d="M{-n.width / 2},{-n.height / 2 + 7} a{n.width
							/ 2},7 0 0,0 {n.width},0 a{n.width
							/ 2},7 0 0,0 {-n.width},0 v{n.height - 14} a{n.width
							/ 2},7 0 0,0 {n.width},0 v{-(n.height - 14)}"
					/>
				{:else if outline(n)}
					<path
						class="box"
						d={outline(n)}
					/>
				{:else}
					<rect
						class="box"
						x={-n.width / 2}
						y={-n.height / 2}
						width={n.width}
						height={n.height}
						rx={corner(n)}
					/>
					{#if n.shape === 'subroutine'}
						<path
							class="box"
							d="M{-n.width / 2 + 8},{-n.height / 2} v{n.height} M{n.width / 2
								- 8},{-n.height / 2} v{n.height}"
						/>
					{/if}
				{/if}
				{#if n.label}
					<TextLines lines={n.text.lines} />
				{/if}
			</g>
		{/each}
		{#each placed.edges as e, i (i)}
			{#if e.text}
				<g
					class="edge-label"
					transform="translate({e.text.x},{e.text.y})"
				>
					<rect
						class="label-back"
						x={-e.text.width / 2 - 4}
						y={-e.text.height / 2 - 2}
						width={e.text.width + 8}
						height={e.text.height + 4}
						rx="3"
					/>
					<TextLines
						class="label"
						lines={e.text.lines}
					/>
				</g>
			{/if}
		{/each}
	{/if}
</Diagram>
