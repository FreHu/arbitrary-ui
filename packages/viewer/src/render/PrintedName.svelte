<script lang="ts">
	// On paper, under the document: which file, and when it was printed. Each table says what of
	// it is left out.
	import { dateFormat } from '@arbitrary-ui/core/infer/intl';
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
	<p class="printed">
		{name} · {dateFormat(format.locale, {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: format.timeZone
		}).format(new Date())}
	</p>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.printed {
			margin-top: 1rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
	}
</style>
