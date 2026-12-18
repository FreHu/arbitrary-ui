<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { PanZoom } from './pan-zoom.svelte';

	/**
	 * Shows a drawing small, and the part of it its pane shows: pressing or dragging on it brings
	 * that point to the pane's middle. What it draws comes from `children`, at the scale it's given.
	 */
	let {
		view,
		width,
		height,
		class: className = '',
		children
	}: {
		view: PanZoom;
		/** Holds the drawing's size at scale 1. */
		width: number;
		height: number;
		class?: string;
		/** Draws the drawing at the minimap's scale. */
		children: Snippet<[number]>;
	} = $props();

	const MAP_WIDTH = 180;
	const MAP_HEIGHT = 120;
	const mapScale = $derived(
		width && height ? Math.min(MAP_WIDTH / width, MAP_HEIGHT / height) : 0
	);

	function onpointer(e: PointerEvent) {
		if (e.type === 'pointermove' && !e.buttons) return;
		if (e.type === 'pointerdown')
			(e.currentTarget as Element).setPointerCapture(e.pointerId);
		const r = (e.currentTarget as Element).getBoundingClientRect();
		view.centerOn(
			(e.clientX - r.left) / mapScale,
			(e.clientY - r.top) / mapScale
		);
	}
</script>

<!-- A pointer's shortcut over the drawing; the pane's keys and buttons do it by keyboard. -->
<div
	class="map {className}"
	aria-hidden="true"
	onpointerdown={onpointer}
	onpointermove={onpointer}
>
	<!-- The drawing and the part in view on layers of their own: panning moves the part in view
	     and leaves the drawing as painted, however much it holds. -->
	<svg
		class="drawn"
		width={width * mapScale + 8}
		height={height * mapScale + 8}
	>
		<g transform="translate(4 4)">
			{@render children(mapScale)}
		</g>
	</svg>
	<svg class="over">
		<rect
			x={4 + (-view.dx / view.scale) * mapScale}
			y={4 + (-view.dy / view.scale) * mapScale}
			width={(view.paneWidth / view.scale) * mapScale}
			height={(view.paneHeight / view.scale) * mapScale}
			class="view"
			stroke-width="1"
		/>
	</svg>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.map {
			position: absolute;
			bottom: 0.5rem;
			left: 0.5rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			/* Opaque: the drawing's text under it would read through the map's shapes. */
			background-color: var(--color-surface);
			box-shadow: var(--shadow-sm);
			cursor: pointer;
		}
		.drawn {
			will-change: transform;
		}
		.over {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			overflow: hidden;
		}
		.view {
			fill: color-mix(in oklab, var(--color-accent-solid) 10%, transparent);
			stroke: var(--color-accent-solid);
		}
	}
</style>
