<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/**
	 * Says, above a table split into rows, which lists it was split along: the table's own rows, then each
	 * list in turn, each but the last a button back to a row per item of it.
	 */
	let {
		top,
		lists,
		leftOut = [],
		onback
	}: {
		/** Names the table's own rows: its key, or the top of the file. */
		top: string;
		lists: readonly string[];
		/** Says what has no row, a phrase each (splitLeftOut). */
		leftOut?: readonly string[];
		/** Goes back to a row per item of a list, keeping the first `kept` lists split. */
		onback: (kept: number) => void;
	} = $props();

	const names = $derived([top, ...lists]);
</script>

<nav
	class="au-split-line split-line"
	aria-label={t('table.splitItems')}
>
	<span class="label">{t('table.splitItems')}</span>
	<ol>
		{#each names as name, i (i)}
			<li>
				{#if i < names.length - 1}
					<button
						class="link"
						title={t('table.splitBackTitle', { name })}
						onclick={() => onback(i)}
					>
						{name}
					</button>
				{:else}
					<span aria-current="location">{name}</span>
				{/if}
			</li>
		{/each}
	</ol>
	{#each leftOut as said (said)}
		<span class="left-out">{said}</span>
	{/each}
</nav>

<style>
	@layer reset, base, components;
	@layer components {
		.split-line {
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: 0.5rem;
			margin-bottom: 0.5rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		ol {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem;
		}
		li:not(:last-child)::after {
			content: '›';
			margin-inline-start: 0.25rem;
		}
		[aria-current] {
			color: var(--color-ink);
		}
	}
</style>
