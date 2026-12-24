<script lang="ts">
	// Shows the web app on a phone: two upright pictures side by side, in the page's light or dark.
	// They load as the reader gets near, into room held by their size.
	import { onMount } from 'svelte';
	import { PHONE_PICTURE, PHONE_PICTURES } from './phone-pictures';
	import { watchForcedScheme } from './site-color-scheme';

	/** Gives a picture's 1x and 2x files, as `srcset` takes them. The site has no base path. */
	const srcset = (name: string, scheme: string) =>
		`/phone/${name}-${scheme}.webp 1x, /phone/${name}-${scheme}@2x.webp 2x`;

	/** Holds the page's light or dark where the header's toggle set another than the system's. */
	let forced = $state<'light' | 'dark'>();
	onMount(() => watchForcedScheme((scheme) => (forced = scheme)));
</script>

<div class="phones">
	{#each PHONE_PICTURES as p (p.name)}
		<picture>
			{#if !forced}
				<source
					media="(prefers-color-scheme: dark)"
					srcset={srcset(p.name, 'dark')}
				/>
			{/if}
			<img
				srcset={srcset(p.name, forced ?? 'light')}
				src="/phone/{p.name}-{forced ?? 'light'}.webp"
				alt={p.alt}
				width={PHONE_PICTURE.width}
				height={PHONE_PICTURE.height}
				loading="lazy"
				decoding="async"
			/>
		</picture>
	{/each}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.phones {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 10rem));
			justify-content: center;
			gap: 0.75rem;
			@media (width >= 48rem) {
				grid-template-columns: repeat(2, 11rem);
			}
		}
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
