<script lang="ts">
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import Playlist from './Playlist.svelte';

	let { model: soundKey, value, path, depth }: ViewProps<string> = $props();
</script>

<Playlist
	tracks={value as Record<string, unknown>[]}
	{soundKey}
	{path}
	{depth}
/>
