<script lang="ts">
	/** Draws the cut mark (⌇) as an icon, in the 24-unit box and strokes Lucide's icons use. */
	let { width, height }: { width?: string; height?: string } = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	viewBox="0 0 24 24"
	{width}
	{height}
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
>
	<path d="M12 2c-3 1.7 3 3.3 0 5s3 3.3 0 5 3 3.3 0 5 3 3.3 0 5" />
</svg>
