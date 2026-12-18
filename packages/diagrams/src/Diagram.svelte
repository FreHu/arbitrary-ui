<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Described } from './source-lines';
	import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
	import DiagramFrame from '@arbitrary-ui/viewer/render/diagram/DiagramFrame.svelte';
	import { codeToggle } from './code-toggle.svelte';

	/**
	 * Frames a Mermaid diagram in the viewer's diagram frame, its menu adding a line that shows the
	 * diagram's code. The title and description the code gives (`accTitle`, `accDescr`) are what
	 * screen readers hear. While a layout is under way, the drawing before it is dimmed, or on a first
	 * draw the frame, at about the size the drawing will have, shows what the diagram is.
	 */
	let {
		svg = $bindable(),
		uid,
		label,
		described,
		width,
		height,
		file,
		items = () => [],
		layingOut,
		children
	}: {
		svg?: SVGSVGElement;
		/** Starts the line ends' ids, unique on the page. */
		uid: string;
		/** Says what it is, for screen readers. */
		label: string;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`): its title wins over `label`. */
		described?: Described;
		width: number;
		height: number;
		/** Holds the name a download gets: `flowchart.svg`. */
		file: string;
		/** Lists the diagram's own menu lines. */
		items?: () => MenuItem[];
		/** Says a layout is under way: the `first`, nothing drawn yet, or one `again` over the drawing shown. */
		layingOut?: 'first' | 'again';
		children: Snippet;
	} = $props();

	const showCode = codeToggle(() => svg);
</script>

<div
	class="laying-out {layingOut ?? ''}"
	aria-busy={layingOut ? 'true' : undefined}
>
	<DiagramFrame
		bind:svg
		{uid}
		label={described?.title || label}
		description={described?.description}
		{width}
		{height}
		{file}
		items={() => [...items(), showCode()]}
	>
		{@render children()}
	</DiagramFrame>
	{#if layingOut === 'first'}
		<p class="caption">{described?.title || label}</p>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.laying-out {
			position: relative;
		}
		.first :global(svg) {
			background: var(--color-subtle);
			border-radius: var(--radius-md);
		}
		/* Dimmed only once the layout takes longer than a glance: a quick one doesn't flicker. */
		.again :global(svg) {
			opacity: 0.55;
			transition: opacity 0.2s 0.15s;
		}
		.caption {
			position: absolute;
			inset: 0;
			display: grid;
			place-items: start center;
			padding-block: 2rem;
			margin: 0;
			color: var(--color-muted);
			font-size: var(--text-sm);
			pointer-events: none;
		}
	}
</style>
