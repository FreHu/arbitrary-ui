<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter, settings } from './context';
	import type { WebImages } from './web-images.svelte';
	import { allowsEveryWeb, allowsWeb, mayLoad } from './web-media';
	import { inBackground } from './in-background';

	/**
	 * Appears over a page whose images from the web don't show (in markdown, table cells, its CSS): how many,
	 * what loading them tells, and the choice to show them on this page, or to ask about one site's:
	 * this page, that site from now on, or its domain.
	 */
	let { images }: { images: WebImages } = $props();

	/** Caps the sites offered one by one; past it, "Show them" still covers the rest. */
	const MAX_SITES = 3;

	const s = settings();
	const count = $derived(images.count);
	const sites = $derived(images.sites.slice(0, MAX_SITES));
	const formatCount = countFormatter();
	const n = $derived(formatCount(count));

	/** Asks about the site's images waiting here, as about its first one; "once" shows them on this page. */
	async function askSite(
		one: { site: string; url: string; count: number },
		button: HTMLElement
	) {
		const onPage = { count: one.count, n: formatCount(one.count) };
		if (!(await mayLoad(s, one.url, 'image', button, onPage))) return;
		if (!allowsWeb(s.webMedia, one.url)) images.shownSites.add(one.site);
	}
</script>

{#if count && !images.shown && !allowsEveryWeb(s.webMedia)}
	<div
		class="au-web-images ask-note offer"
		role="note"
	>
		<p>{t('webMedia.privacy')} {t('webMedia.imagesOffer', { count, n })}</p>
		<div class="answers">
			<button
				class="secondary-button"
				onclick={() => (images.shown = true)}
			>
				{t('webMedia.imagesShow', { count })}
			</button>
			{#each sites as one (one.site)}
				<button
					class="secondary-button"
					onclick={(e) => inBackground(askSite(one, e.currentTarget))}
				>
					{t('webMedia.imagesFromSite', { site: one.site })}
				</button>
			{/each}
		</div>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.offer {
			max-width: 80ch;
		}
		.answers {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
		}
	}
</style>
