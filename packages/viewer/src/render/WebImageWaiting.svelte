<script lang="ts">
	import type { WebImages } from './web-images.svelte';

	/**
	 * Adds an image from the web that isn't shown to the page's count while it's on the page, for the
	 * page's offer. Draws nothing; a component so only the cells holding such an image pay for it.
	 */
	let {
		images,
		url,
		built
	}: { images: WebImages; url: string; built: boolean } = $props();

	// The page's WebImages is the same for as long as the cell shows: read once.
	// svelte-ignore state_referenced_locally
	images.hold(() => [{ url, built }]);
</script>
