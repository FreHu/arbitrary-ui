<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Strip above the preview: an error is announced at once, a warning when the reader is idle. */
	let {
		tone,
		mono = false,
		class: extra = '',
		children
	}: {
		tone: 'error' | 'warn' | 'info';
		mono?: boolean;
		class?: string;
		children: Snippet;
	} = $props();

	const TONES = {
		error:
			'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300',
		warn: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300',
		info: 'border-line bg-accent-soft text-ink-soft'
	};
</script>

<div
	class="border-b px-4 py-2 text-xs {TONES[tone]} {extra}"
	class:font-mono={mono}
	role={tone === 'error' ? 'alert' : 'status'}
>
	{@render children()}
</div>
