<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { sitesNamed } from './web-media';

	/**
	 * Says that addresses hold values of the file, which sites would get them, and shows one: in the page's
	 * offer of images from the web, and in the question before a sound plays.
	 */
	let { addresses }: { addresses: readonly string[] } = $props();

	const sites = $derived(sitesNamed(addresses));
	/** Holds the first address as the browser would send it. */
	const example = $derived(
		URL.canParse(addresses[0]) ? new URL(addresses[0]).href : addresses[0]
	);
</script>

<div class="au-built-addresses">
	<p class="sites">
		{t('webMedia.built', { sites: sites.names, count: sites.count })}
	</p>
	<code class="example">{example}</code>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* Every site is named, and data in the names can make them many: the buttons stay in reach. */
		.sites {
			max-height: 8rem;
			overflow-y: auto;
			overflow-wrap: anywhere;
		}
		.example {
			display: block;
			max-height: 6rem;
			margin-top: 0.25rem;
			overflow-y: auto;
			overflow-wrap: anywhere;
		}
	}
</style>
