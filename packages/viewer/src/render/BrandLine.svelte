<script lang="ts">
	// Under the document, small: who made what shows it. The host's setting (ViewerSettings.brand),
	// linking off the page, never to an app route.
	/* eslint-disable svelte/no-navigation-without-resolve */
	import { shownBrand } from '../brand';
	import type { Brand } from '../types';

	let { brand }: { brand?: Brand | false } = $props();

	const shown = $derived(shownBrand(brand));
</script>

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
				{shown.text}
			</a>
		{:else}
			{shown.text}
		{/if}
	</footer>
{/if}
