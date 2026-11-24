<script lang="ts">
	/** Shows a sample over an empty editor, where the text would start: what the tab takes. */
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="placeholder">{@render children()}</div>

<style>
	@layer reset, base, components;
	@layer components {
		.placeholder {
			pointer-events: none;
			position: absolute;
			top: 0;
			right: 0;
			left: 3.5rem;
			padding: 0.25rem;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: 1.25rem;
			white-space: pre;
			color: var(--color-muted);
		}
	}
</style>
