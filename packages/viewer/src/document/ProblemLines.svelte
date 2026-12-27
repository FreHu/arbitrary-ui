<script lang="ts">
	/**
	 * Lists what a file says wrong in a warning above the document: the first few lines, the rest
	 * after a click on how many more there are.
	 */
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Sets how many lines show until the reader asks for the rest. */
	const FIRST = 5;

	let {
		about,
		lines
	}: {
		/** Names the files the lines are about: lines about others start folded. */
		about: string;
		lines: readonly string[];
	} = $props();

	/** Shows every line, once the reader asks, and through edits of the same files. */
	let all = $derived.by(() => {
		void about;
		return false;
	});
	const folded = $derived(all ? 0 : Math.max(0, lines.length - FIRST));
</script>

<div
	class="banner warn screen-only mono"
	role="status"
>
	{#each lines.slice(0, lines.length - folded) as line, i (i)}<div>
			{line}
		</div>{/each}
	{#if folded}<div>
			<button
				class="link"
				onclick={() => (all = true)}
			>
				{t('common.andMore', { n: formatCount(folded, uiLanguage()) })}
			</button>
		</div>{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.mono {
			font-family: var(--font-mono);
		}
	}
</style>
