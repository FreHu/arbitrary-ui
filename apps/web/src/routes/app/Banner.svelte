<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Strip above the preview: an error is announced at once, a warning when the reader is idle. */
	let {
		tone,
		mono = false,
		class: extra = '',
		children
	}: {
		tone: 'error' | 'warn';
		mono?: boolean;
		class?: string;
		children: Snippet;
	} = $props();

	const TONES = {
		error: 'border-bad-line bg-bad-soft text-bad-ink',
		warn: 'border-warn-line bg-warn-soft text-warn-ink'
	};
</script>

<div
	class="border-b px-4 py-2 text-xs print:hidden {TONES[tone]} {extra}"
	class:font-mono={mono}
	role={tone === 'error' ? 'alert' : 'status'}
>
	{@render children()}
</div>
