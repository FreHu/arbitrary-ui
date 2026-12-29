<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter, settings } from './context';
	import type { WebImages } from './web-images.svelte';
	import { allowsEveryWeb, allowsWeb, mayLoad, sitesNamed } from './web-media';
	import { inBackground } from './in-background';
	import BuiltAddresses from './BuiltAddresses.svelte';

	/**
	 * Appears over a page whose images from the web don't show (in markdown, table cells, its CSS): how many,
	 * what loading them tells, and the choice to show them on this page, or to ask about one site's:
	 * this page, that site from now on, or its domain. Images whose address holds values of the file,
	 * and those its own CSS names, wait even where every site is allowed, and the offer says why.
	 */
	let { images }: { images: WebImages } = $props();

	/** Caps the sites offered one by one; past it, "Show them" still covers the rest. */
	const MAX_SITES = 3;

	const s = settings();
	const written = $derived(
		images.shown || allowsEveryWeb(s.webMedia) ? [] : images.written
	);
	const built = $derived(images.builtAllowed ? [] : images.built);
	/** Lists what the document's own CSS names: nothing once the reader let it load. */
	const styles = $derived(images.styles);
	const styleSites = $derived(sitesNamed(styles));
	const count = $derived(written.length + built.length + styles.length);
	const sites = $derived(
		written.length ? images.sites.slice(0, MAX_SITES) : []
	);
	const formatCount = countFormatter();
	const n = $derived(formatCount(count));

	/** Asks about the site's images waiting here, as about its first one; "once" shows them on this page. */
	async function askSite(
		one: { site: string; url: string; count: number },
		button: HTMLElement
	) {
		const onPage = { count: one.count, n: formatCount(one.count) };
		if (!(await mayLoad(s, one.url, { near: button, onPage }))) return;
		if (!allowsWeb(s.webMedia, one.url)) images.showSite(one.site);
	}

	/** Shows what the offer counts: the text above the button said what goes out with it. */
	function showAll() {
		const [all, values, css] = [written, built, styles].map(
			(l) => l.length > 0
		);
		if (all) images.showAll();
		if (values) images.allowBuilt();
		if (css) images.allowStyles();
	}
</script>

{#if count && !s.webMedia?.blocked}
	<div
		class="au-web-images ask-note offer"
		role="note"
	>
		<p>{t('webMedia.privacy')} {t('webMedia.imagesOffer', { count, n })}</p>
		{#if styles.length}
			<p>
				{t('webMedia.styles', {
					sites: styleSites.names,
					count: styleSites.count
				})}
			</p>
		{/if}
		{#if built.length}<BuiltAddresses addresses={built} />{/if}
		<div class="answers">
			<button
				class="secondary-button"
				onclick={showAll}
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
		.answers {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
		}
	}
</style>
