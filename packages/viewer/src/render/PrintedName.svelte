<script lang="ts">
	// On paper, under the document: which file, and when it was printed. Each table says what of
	// it is left out.
	import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
	import { printing } from './printing.svelte.ts';

	let {
		name,
		format
	}: {
		name: string;
		format: Pick<FormatOptions, 'locale' | 'timeZone'>;
	} = $props();
</script>

{#if printing.on}
	<p class="mt-4 text-xs text-muted">
		{name} · {new Intl.DateTimeFormat(format.locale, {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: format.timeZone
		}).format(new Date())}
	</p>
{/if}
