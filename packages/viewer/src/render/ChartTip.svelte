<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Floating tooltip box for charts, positioned in px inside the nearest `relative` parent. */
	let {
		left,
		top,
		children
	}: { left: number; top: number; children: Snippet } = $props();
</script>

<div
	class="au-chart-tip pointer-events-none absolute z-10 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
	style:left="{left}px"
	style:top="{top}px"
>
	{@render children()}
</div>
