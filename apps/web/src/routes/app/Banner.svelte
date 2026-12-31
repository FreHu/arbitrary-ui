<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Shows a strip above the preview: an error is announced at once, a warning when the reader is idle.
	 * With `actions`, the words and the buttons share one row (the `banner-row` class).
	 */
	let {
		tone,
		class: extra = '',
		actions,
		children
	}: {
		tone: 'error' | 'warn' | 'note';
		class?: string;
		/** Holds the buttons that go after the words. */
		actions?: Snippet;
		children: Snippet;
	} = $props();
</script>

<div
	class={[`banner ${tone} screen-only ${extra}`, { 'banner-row': actions }]}
	role={tone === 'error' ? 'alert' : 'status'}
>
	{#if actions}
		<div class="message">{@render children()}</div>
		<div class="actions">{@render actions()}</div>
	{:else}
		{@render children()}
	{/if}
</div>
