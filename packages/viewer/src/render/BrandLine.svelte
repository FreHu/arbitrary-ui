<script lang="ts">
	// Sits under the document, small: who made what shows it. The host's setting (ViewerSettings.brand),
	// linking off the page, never to an app route.
	/* eslint-disable svelte/no-navigation-without-resolve */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { shownBrand } from '../brand';
	import type { Brand } from '../types';
	import Logo from './Logo.svelte';

	let { brand, licensee }: { brand?: Brand | false; licensee?: string } =
		$props();

	const shown = $derived(shownBrand(brand));
	/** Says whose license the product's own line credits: the licensee's name, or "Free". */
	const ownText = $derived(
		licensee ? t('license.badgeLicensed', { licensee }) : t('license.badgeFree')
	);
	/** Unset is the product's own line, which carries its mark; a host's brand is text only. */
	const ours = $derived(brand === undefined);
</script>

{#snippet label(text: string)}
	{#if ours}<Logo class="logo line-icon" />{/if}{text}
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
				{@render label(ours ? ownText : shown.text)}
			</a>
		{:else}
			{@render label(ours ? ownText : shown.text)}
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
			--line-icon-size: 1.3333em;
			margin-right: 0.375rem;
			border-radius: 3px;
		}
	}
</style>
