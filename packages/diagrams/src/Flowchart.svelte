<script lang="ts">
	import type { Described } from './source-lines';
	import Cluster from './Cluster.svelte';
	import Diagram from './Diagram.svelte';
	import EdgeLabel from './EdgeLabel.svelte';
	import type { Flowchart } from './flowchart';
	import { flowchartJob, type PlacedNode } from './layout';
	import { LayoutMenu } from './layout-menu.svelte';
	import { DagreLayout, layingOut } from './layouts.svelte';
	import { t } from './i18n/index';
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';
	import { edgePath } from '@arbitrary-ui/viewer/render/diagram/edge-path';

	/**
	 * Draws a flowchart in the viewer's colors: dagre places it, SVG draws it, the page's font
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

	const layout = new LayoutMenu(() => chart.direction);

	const laidOut = new DagreLayout(
		() =>
			svg
			&& flowchartJob(chart, measurer(svg), {
				direction: layout.direction,
				spacing: layout.spacing,
				labels: layout.labels
			})
	);
	const placed = $derived(laidOut.shown.placed);

	/** Returns the outline of a node's shape, around its center. */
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
	{...layingOut(laidOut.shown)}
	{file}
	items={() => layout.items()}
>
	{#if placed}
		{#each placed.clusters as c (c.id)}
			<Cluster cluster={c} />
		{/each}
		{#each placed.edges as e, i (i)}
			{#if e.line !== 'invisible'}
				<path
					class="edge line {e.line}"
					d={edgePath(e.points, layout.curved)}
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
				<EdgeLabel text={e.text} />
			{/if}
		{/each}
	{/if}
</Diagram>
