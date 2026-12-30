<script lang="ts">
	// Shows one of the site's pictures in the page's light or dark. It loads as the reader gets near,
	// into room held by its size.
	import { onMount } from 'svelte';
	import { watchForcedScheme } from './site-color-scheme';

	let {
		path,
		alt,
		width,
		height
	}: {
		/** Names the picture's files: `/phone/table` for `/phone/table-light.webp`, `-dark`, `@2x`. */
		path: string;
		alt: string;
		width: number;
		height: number;
	} = $props();

	/** Gives the picture's 1x and 2x files, as `srcset` takes them. The site has no base path. */
	const srcset = (scheme: string) =>
		`${path}-${scheme}.webp 1x, ${path}-${scheme}@2x.webp 2x`;

	/** Holds the page's light or dark where the header's toggle set another than the system's. */
	let forced = $state<'light' | 'dark'>();
	onMount(() => watchForcedScheme((scheme) => (forced = scheme)));
</script>

<picture>
	{#if !forced}
		<source
			media="(prefers-color-scheme: dark)"
			srcset={srcset('dark')}
		/>
	{/if}
	<img
		srcset={srcset(forced ?? 'light')}
		src="{path}-{forced ?? 'light'}.webp"
		{alt}
		{width}
		{height}
		loading="lazy"
		decoding="async"
	/>
</picture>

<style>
	@layer reset, base, components;
	@layer components {
		img {
			display: block;
			width: 100%;
			height: auto;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-xl);
			box-shadow: 0 1rem 2.5rem -1.5rem
				color-mix(in oklab, var(--color-ink), transparent 70%);
		}
	}
</style>
