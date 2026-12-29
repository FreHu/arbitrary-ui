<script lang="ts">
	import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { siteOf } from '@arbitrary-ui/core/infer/values/links';

	/**
	 * Says that addresses hold values of the file, which sites would get them, and shows one: in the page's
	 * offer of images from the web, and in the question before a sound plays.
	 */
	let { addresses }: { addresses: readonly string[] } = $props();

	/** Caps the sites named one by one. */
	const MAX_SITES = 3;

	const sites = $derived.by(() => {
		const all = [...new Set(addresses.map((a) => siteOf(a) ?? a))];
		const more = all.length - MAX_SITES;
		return listOf(
			more > 0
				? [...all.slice(0, MAX_SITES), t('common.nMore', { n: more })]
				: all,
			'conjunction'
		);
	});
	/** Holds the first address as the browser would send it. */
	const example = $derived(
		URL.canParse(addresses[0]) ? new URL(addresses[0]).href : addresses[0]
	);
</script>

<p class="au-built-addresses">
	{t('webMedia.built', { sites })}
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
