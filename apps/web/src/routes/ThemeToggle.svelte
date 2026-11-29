<script lang="ts">
	// Switches the site between light and dark: the sun in dark, the moon in light, showing where a
	// click goes. The page's <arbitrary-ui> tags follow (TagView watches the page's theme).
	import IconMoon from '~icons/lucide/moon';
	import IconSun from '~icons/lucide/sun';
	import { onMount } from 'svelte';
	import { shownDark, toggleSiteTheme } from './site-theme';

	let dark = $state(false);
	onMount(() => {
		dark = shownDark();
	});
</script>

<button
	type="button"
	class="toggle"
	aria-label="Dark theme"
	aria-pressed={dark}
	onclick={() => {
		toggleSiteTheme();
		dark = shownDark();
	}}
>
	{#if dark}
		<IconSun class="icon" />
	{:else}
		<IconMoon class="icon" />
	{/if}
</button>

<style>
	@layer reset, base, components;
	@layer components {
		.toggle {
			display: grid;
			place-items: center;
			width: 2.25rem;
			height: 2.25rem;
			border-radius: var(--radius-md);
			color: var(--color-muted);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
					color: var(--color-ink);
				}
			}
		}
		.toggle :global(.icon) {
			width: 1.25rem;
			height: 1.25rem;
		}
	}
</style>
