<script lang="ts">
	import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';

	/** Draws the words on a line between two boxes, on a patch of the page's color that hides the line under them. */
	let { text }: { text: Measured & { x: number; y: number } } = $props();
</script>

<g
	class="edge-label"
	transform="translate({text.x},{text.y})"
>
	<rect
		class="label-back"
		x={-text.width / 2 - 4}
		y={-text.height / 2 - 2}
		width={text.width + 8}
		height={text.height + 4}
		rx="3"
	/>
	<TextLines
		class="label"
		lines={text.lines}
	/>
</g>
