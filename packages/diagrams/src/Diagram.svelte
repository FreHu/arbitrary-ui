<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Described } from './source-lines';
	import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
	import DiagramFrame from '@arbitrary-ui/viewer/render/diagram/DiagramFrame.svelte';
	import { codeToggle } from './code-toggle.svelte';

	/**
	 * Frames a Mermaid diagram in the viewer's diagram frame, its menu adding a line that shows the
	 * diagram's code. The title and description the code gives (`accTitle`, `accDescr`) are what
	 * screen readers hear.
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
		children: Snippet;
	} = $props();

	const showCode = codeToggle(() => svg);
</script>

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
