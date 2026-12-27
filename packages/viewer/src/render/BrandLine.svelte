<script lang="ts">
	// Sits under the document, small: who made what shows it. The host's setting (ViewerSettings.brand),
	// linking off the page, never to an app route.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { shownBrand } from '../brand';
	import type { Brand } from '../types';
	import Logo from './Logo.svelte';

	let { brand, licensee }: { brand?: Brand | false; licensee?: string } =
		$props();

	const shown = $derived(shownBrand(brand));
	/** Says whose license the product's own line credits: the licensee's name, or no one's. */
	const ownText = $derived(
		licensee ? t('license.badgeLicensed', { licensee }) : t('license.badge')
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
			<!-- eslint-disable svelte/no-navigation-without-resolve -- the brand's address on the web, never an app route -->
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
