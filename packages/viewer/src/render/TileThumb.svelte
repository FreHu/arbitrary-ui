<script lang="ts">
	// Shows a tile's picture: from the opened folder by its path, read through the host, or in the data.
	import { settings } from './context';
	import { FileBeside } from './file-beside.svelte';

	let {
		source,
		fallback
	}: {
		source: { local: string } | { inline: string };
		/** Shows while the picture is read, and in its place when it can't be. */
		fallback: import('svelte').Snippet;
	} = $props();

	const s = settings();
	const beside = new FileBeside(s, () =>
		'local' in source ? source.local : undefined
	);
	const url = $derived('inline' in source ? source.inline : beside.url);
</script>

{#if url}
	<img
		class="au-tile-picture picture"
		src={url}
		alt=""
		loading="lazy"
		decoding="async"
	/>
{:else}
	{@render fallback()}
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.picture {
			width: 100%;
			height: 100%;
			object-fit: contain;
			border-radius: var(--radius-sm);
		}
	}
</style>
