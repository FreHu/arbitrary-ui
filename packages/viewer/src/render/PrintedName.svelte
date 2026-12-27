<script lang="ts">
	// Prints, above the document on paper: which file, and what it was exported from. Always rendered and
	// shown by print CSS alone: `window.print()` pauses the page, where no new block can render.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { shownBrand } from '../brand';
	import type { Brand } from '../types';

	let { name, brand }: { name: string; brand?: Brand | false } = $props();

	const shown = $derived(shownBrand(brand));
</script>

<header class="printed">
	<h1 class="name">{name}</h1>
	{#if shown}
		{const from = $derived(t('document.exportedFrom', { brand: shown.text }))}
		{#if shown.href}
			<!-- eslint-disable svelte/no-navigation-without-resolve -- the brand's address on the web, never an app route -->
			<a
				href={shown.href}
				target="_blank"
				rel="noopener noreferrer"
				class="from"
			>
				{from}
			</a>
		{:else}
			<span class="from">{from}</span>
		{/if}
	{/if}
</header>

<style>
	@layer reset, base, components;
	@layer components {
		.printed {
			display: none;
			@media print {
				display: flex;
			}
			align-items: baseline;
			justify-content: space-between;
			gap: 1rem;
			margin-bottom: 1rem;
		}
		.name {
			min-width: 0;
			overflow-wrap: anywhere;
			font-size: var(--text-xl);
			line-height: var(--text-xl--line-height);
			font-weight: 600;
		}
		.from {
			flex-shrink: 0;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
	}
</style>
