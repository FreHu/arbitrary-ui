<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { sitesNamed } from './web-media';

	/**
	 * Says that addresses hold values of the file, which sites would get them, and shows one: in the page's
	 * offer of images from the web, and in the question before a sound plays.
	 */
	let { addresses }: { addresses: readonly string[] } = $props();

	/** Holds the first address as the browser would send it. */
	const example = $derived(
		URL.canParse(addresses[0]) ? new URL(addresses[0]).href : addresses[0]
	);
</script>

<p class="au-built-addresses">
	{t('webMedia.built', { sites: sitesNamed(addresses).names })}
	<code class="example">{example}</code>
</p>

<style>
	@layer reset, base, components;
	@layer components {
		.example {
			display: block;
			max-height: 6rem;
			margin-top: 0.25rem;
			overflow-y: auto;
			overflow-wrap: anywhere;
		}
	}
</style>
