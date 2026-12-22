<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Shows a floating tooltip box for charts, positioned in px inside the nearest positioned parent. Its
	 * lines take `tip-head` (the name or the main figure), `tip-line` (the figures), `tip-note` (what's less important)
	 * and `tip-key` (a swatch before the words).
	 */
	let {
		left,
		top,
		children
	}: { left: number; top: number; children: Snippet } = $props();
</script>

<div
	class="au-chart-tip tip"
	style:left="{left}px"
	style:top="{top}px"
>
	{@render children()}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.tip {
			position: absolute;
			z-index: 10;
			padding: 0.375rem 0.625rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			background-color: var(--color-surface);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			white-space: nowrap;
			box-shadow: var(--shadow-md);
			pointer-events: none;
		}
		/* The lines are the chart's markup, rendered here: scoping doesn't reach them. */
		.tip :global(.tip-head) {
			font-weight: var(--weight-medium);
			color: var(--color-ink);
			font-variant-numeric: tabular-nums;
		}
		.tip :global(.tip-line) {
			color: var(--color-ink-soft);
			font-variant-numeric: tabular-nums;
		}
		.tip :global(.tip-note) {
			color: var(--color-muted);
			font-variant-numeric: tabular-nums;
		}
		.tip :global(.tip-key) {
			display: flex;
			align-items: center;
			gap: 0.375rem;
		}
		.tip :global(.swatch) {
			width: 0.5rem;
			height: 0.5rem;
		}
	}
</style>
