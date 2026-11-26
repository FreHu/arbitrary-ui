<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Shows a strip above the preview: an error is announced at once, a warning when the reader is idle.
	 * With `actions`, the words and the buttons share one row: the words take the width left, each button
	 * keeps its size and underlines on hover.
	 */
	let {
		tone,
		mono = false,
		centered = false,
		class: extra = '',
		actions,
		children
	}: {
		tone: 'error' | 'warn' | 'note';
		mono?: boolean;
		/** Centers the words and buttons on one line, where a row of several lines aligns them to the top. */
		centered?: boolean;
		class?: string;
		/** Holds the buttons that go after the words. */
		actions?: Snippet;
		children: Snippet;
	} = $props();
</script>

<div
	class="banner {tone} screen-only {extra}"
	class:mono
	class:row={actions}
	class:centered
	role={tone === 'error' ? 'alert' : 'status'}
>
	{#if actions}
		<div class="text">{@render children()}</div>
		{@render actions()}
	{:else}
		{@render children()}
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.mono {
			font-family: var(--font-mono);
		}
		.row {
			display: flex;
			align-items: flex-start;
			gap: 0.75rem;
			&.centered {
				align-items: center;
			}
		}
		.text {
			min-width: 0;
			flex: 1;
		}
		.row > :global(button) {
			flex-shrink: 0;
			@media (hover: hover) {
				&:hover {
					text-decoration-line: underline;
				}
			}
		}
	}
</style>
