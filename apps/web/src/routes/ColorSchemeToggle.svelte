<script lang="ts">
	// Switches the site between light and dark: the sun in dark, the moon in light, showing where a
	// click goes. The page's <arbitrary-ui> tags follow (TagView watches the page's light or dark).
	import IconMoon from '~icons/lucide/moon';
	import IconSun from '~icons/lucide/sun';
	import { onMount } from 'svelte';
	import { shownDark, toggleSiteColorScheme } from './site-color-scheme';

	let dark = $state(false);
	onMount(() => {
		dark = shownDark();
	});
</script>

<button
	type="button"
	class="site-icon-button"
	aria-label="Dark theme"
	aria-pressed={dark}
	onclick={() => {
		toggleSiteColorScheme();
		dark = shownDark();
	}}
>
	{#if dark}
		<IconSun class="icon" />
	{:else}
		<IconMoon class="icon" />
	{/if}
</button>
