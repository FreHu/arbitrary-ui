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
	{#if ours}<Logo class="logo" />{/if}{text}
{/snippet}

{#if shown}
	<footer
		part="brand"
		class="au-brand brand screen-only"
	>
		{#if shown.href}
			<a
				href={shown.href}
				target="_blank"
				rel="noopener noreferrer"
				class="home"
			>
				{@render label(shown.text)}
			</a>
		{:else}
			{@render label(shown.text)}
		{/if}
	</footer>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.brand {
			padding: 0.5rem 0.625rem 0.75rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			@media (width >= 48rem) {
				padding-inline: 1rem;
			}
		}
		.home {
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
					text-decoration-line: underline;
				}
			}
		}
		.brand :global(.logo) {
			display: inline-block;
			width: 1rem;
			height: 1rem;
			margin-right: 0.375rem;
			border-radius: 3px;
			vertical-align: -3px;
		}
	}
</style>
