<script lang="ts">
	import type { Described } from './source-lines';
	import Diagram from './Diagram.svelte';
	import { t } from './i18n/index';
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';
	import { slotVar } from '@arbitrary-ui/viewer/render/charts/palette';
	import { MAX_SERIES } from '@arbitrary-ui/core/infer/shapes/bars';
	import type { Mindmap } from './mindmap';
	import { placeMindmap, type PlacedTopic } from './mindmap-layout';

	/**
	 * Draws a mind map in the viewer's colors: the root in the middle, its branches either side, each
	 * branch in a color of the chart palette. Its words stay text, for search and copying.
	 * Right-click to show its code or take it along as SVG.
	 */
	let {
		map,
		described
	}: {
		map: Mindmap;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
	} = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();

	const placed = $derived(svg && placeMindmap(map, measurer(svg, 180)));

	/** Returns a branch's color: the palette's in turn, the root the accent. */
	const color = (branch: number) =>
		branch < 0
			? 'var(--color-accent-solid)'
			: `var(${slotVar(branch % MAX_SERIES)})`;

	/** Sets how thick a line is: thickest from the root, thinner further out. */
	const thickness = (depth: number) => Math.max(1.5, 4.5 - depth);

	/** Steps from about every `step` pixels along a side, at least once. */
	const along = (from: number, to: number, step: number) => {
		const n = Math.max(1, Math.round(Math.abs(to - from) / step));
		return Array.from({ length: n }, (_, i) => from + ((to - from) * i) / n);
	};

	/** Lists points around a box's edge, clockwise from its top left, about `step` pixels apart. */
	function around(w: number, h: number, step: number): [number, number][] {
		return [
			...along(-w, w, step).map((x): [number, number] => [x, -h]),
			...along(-h, h, step).map((y): [number, number] => [w, y]),
			...along(w, -w, step).map((x): [number, number] => [x, h]),
			...along(h, -h, step).map((y): [number, number] => [-w, y])
		];
	}

	/** Returns a closed path through `points`, `step` drawing the way from each to the next. */
	function ring(
		points: [number, number][],
		step: (from: [number, number], to: [number, number]) => string
	): string {
		const ways = points.map((p, i) => step(p, points[(i + 1) % points.length]));
		return `M${points[0][0]},${points[0][1]} ${ways.join(' ')} Z`;
	}

	/** Returns the outline of a topic drawn as a path, around its center; '' for one drawn otherwise. */
	function outline(n: PlacedTopic): string {
		const w = n.width / 2;
		const h = n.height / 2;
		switch (n.shape) {
			case 'hexagon': {
				const s = h / 2;
				return `M${-w + s},${-h} L${w - s},${-h} L${w},0 L${w - s},${h} L${-w + s},${h} L${-w},0 Z`;
			}
			case 'cloud': {
				// Puffs bulging out between points around a box inside its own.
				return ring(around(w - 8, h - 8, 20), ([x, y], [nx, ny]) => {
					const r = Math.hypot(nx - x, ny - y) * 0.6;
					return `A${r},${r} 0 0 1 ${nx},${ny}`;
				});
			}
			case 'bang': {
				// Spikes out between points around a box inside its own.
				const inset = 7;
				return ring(around(w - inset, h - inset, 18), ([x, y], [nx, ny]) => {
					const len = Math.hypot(nx - x, ny - y) || 1;
					// Out from the side, at right angles to it: clockwise, so to the left of the way.
					const sx = (x + nx) / 2 + ((ny - y) / len) * inset;
					const sy = (y + ny) / 2 - ((nx - x) / len) * inset;
					return `L${sx},${sy} L${nx},${ny}`;
				});
			}
			default:
				return '';
		}
	}
</script>

<Diagram
	bind:svg
	{uid}
	{described}
	label={t('diagrams.mindmap', {
		count: map.count,
		n: String(map.count)
	})}
	width={placed?.width ?? 0}
	height={placed?.height ?? 0}
	file="mindmap.svg"
>
	{#if placed}
		{#each placed.links as l, i (i)}
			<path
				class="link"
				d={l.d}
				style:--branch={color(l.branch)}
				stroke-width={thickness(l.depth)}
			/>
		{/each}
		{#each placed.topics as n, i (i)}
			<g
				class="node {n.shape}"
				class:root={!n.depth}
				style:--branch={color(n.branch)}
				transform="translate({n.x},{n.y})"
			>
				{#if n.shape === 'default'}
					<line
						class="underline"
						x1={-n.width / 2}
						x2={n.width / 2}
						y1={n.height / 2}
						y2={n.height / 2}
						stroke-width={thickness(n.depth)}
					/>
				{:else if n.shape === 'circle'}
					<circle
						class="shape"
						r={n.width / 2}
					/>
				{:else if n.shape === 'square' || n.shape === 'rounded'}
					<rect
						class="shape"
						x={-n.width / 2}
						y={-n.height / 2}
						width={n.width}
						height={n.height}
						rx={n.shape === 'rounded' ? Math.min(12, n.height / 2) : 2}
					/>
				{:else}
					<path
						class="shape"
						d={outline(n)}
					/>
				{/if}
				<TextLines lines={n.text.lines} />
			</g>
		{/each}
	{/if}
</Diagram>

<style>
	@layer reset, base, components;
	@layer components {
		.link {
			fill: none;
			stroke: var(--branch);
		}
		.shape {
			fill: color-mix(in oklab, var(--branch) 14%, var(--color-surface));
			stroke: var(--branch);
			stroke-width: 1.5;
		}
		.root .shape {
			fill: color-mix(in oklab, var(--branch) 22%, var(--color-surface));
			stroke-width: 2;
		}
		.root :global(text) {
			font-weight: 600;
		}
		.underline {
			stroke: var(--branch);
			stroke-linecap: round;
		}
	}
</style>
