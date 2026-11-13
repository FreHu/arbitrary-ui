<script lang="ts">
	// Under the document, small: who made what shows it. The host's setting (ViewerSettings.brand),
	// linking off the page, never to an app route.
	/* eslint-disable svelte/no-navigation-without-resolve */
	import { shownBrand } from '../brand';
	import type { Brand } from '../types';
	import Logo from './Logo.svelte';

	let { brand }: { brand?: Brand | false } = $props();

	const shown = $derived(shownBrand(brand));
	/** Unset is the product's own line, which carries its mark; a host's brand is text only. */
	const ours = $derived(brand === undefined);
</script>

{#snippet label(text: string)}
	{#if ours}<Logo
			class="mr-1.5 inline-block size-4 rounded-[3px] align-[-3px]"
		/>{/if}{text}
{/snippet}

{#if shown}
	<footer
		part="brand"
		class="au-brand px-2.5 pt-2 pb-3 text-xs text-muted md:px-4 print:hidden"
	>
		{#if shown.href}
			<a
				href={shown.href}
				target="_blank"
				rel="noopener noreferrer"
				class="hover:text-ink hover:underline"
			>
				{@render label(shown.text)}
			</a>
		{:else}
			{@render label(shown.text)}
		{/if}
	</footer>
{/if}
