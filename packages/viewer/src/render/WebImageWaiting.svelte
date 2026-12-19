<script lang="ts">
	import type { WebImages } from './web-images.svelte';

	/**
	 * Adds an image from the web that isn't shown to the page's count while it's on the page, for the
	 * page's offer. Draws nothing; a component so only the cells holding such an image pay for it.
	 */
	let { images, url }: { images: WebImages; url: string } = $props();

	images.hold(() => [url]);
</script>
