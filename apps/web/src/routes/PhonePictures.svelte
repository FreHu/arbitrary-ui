<script lang="ts">
	// Shows the web app on a phone: two upright pictures side by side.
	import { PHONE_PICTURE, PHONE_PICTURES } from './phone-pictures';
	import SchemePicture from './SchemePicture.svelte';
</script>

<div class="phones">
	{#each PHONE_PICTURES as p (p.name)}
		<SchemePicture
			path="/phone/{p.name}"
			alt={p.alt}
			{...PHONE_PICTURE}
		/>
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
	}
</style>
