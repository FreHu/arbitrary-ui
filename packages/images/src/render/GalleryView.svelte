<script lang="ts">
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import Gallery from './Gallery.svelte';
	import ImageCompare from './ImageCompare.svelte';

	let { model: imageKey, value, path, depth }: ViewProps<string> = $props();
	const images = $derived(value as Record<string, unknown>[]);
</script>

<!-- Two images compare, one over the other; more make a gallery. -->
{#if images.length === 2}
	<ImageCompare
		images={[images[0], images[1]]}
		{imageKey}
		{path}
		{depth}
	/>
{:else}
	<Gallery
		{images}
		{imageKey}
		{path}
		{depth}
	/>
{/if}
