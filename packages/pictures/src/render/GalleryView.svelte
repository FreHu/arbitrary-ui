<script lang="ts">
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import Gallery from './Gallery.svelte';
	import PictureCompare from './PictureCompare.svelte';

	let { model: pictureKey, value, path, depth }: ViewProps<string> = $props();
	const pictures = $derived(value as Record<string, unknown>[]);
</script>

<!-- Two pictures compare, one over the other; more make a gallery. -->
{#if pictures.length === 2}
	<PictureCompare
		pictures={[pictures[0], pictures[1]]}
		{pictureKey}
		{path}
		{depth}
	/>
{:else}
	<Gallery
		{pictures}
		{pictureKey}
		{path}
		{depth}
	/>
{/if}
