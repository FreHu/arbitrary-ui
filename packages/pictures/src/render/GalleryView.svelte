<script lang="ts">
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import Gallery from './Gallery.svelte';

	let { model: pictureKey, value, path, depth }: ViewProps<string> = $props();
</script>

<Gallery
	pictures={value as Record<string, unknown>[]}
	{pictureKey}
	{path}
	{depth}
/>
