<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Shows a strip above the preview: an error is announced at once, a warning when the reader is idle. */
	let {
		tone,
		mono = false,
		class: extra = '',
		children
	}: {
		tone: 'error' | 'warn' | 'note';
		mono?: boolean;
		class?: string;
		children: Snippet;
	} = $props();
</script>

<div
	class="banner {tone} screen-only {extra}"
	class:mono
	role={tone === 'error' ? 'alert' : 'status'}
>
	{@render children()}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.mono {
			font-family: var(--font-mono);
		}
	}
</style>
