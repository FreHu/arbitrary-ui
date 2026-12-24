<script lang="ts">
	import type { FileWarning } from '@arbitrary-ui/core/input/file-warnings';
	import PlacesStrip from './PlacesStrip.svelte';

	/**
	 * Shows what an exported page says is wrong with its files, a strip each, under the file's name where
	 * the words don't give it. The page has no text, so its places are named, not shown.
	 */
	let { warnings }: { warnings: readonly FileWarning[] } = $props();
</script>

{#each warnings as w, i (i)}
	<PlacesStrip
		kind={w.kind}
		intro={w.file ? `${w.file}: ${w.intro}` : w.intro}
		places={w.places}
		more={w.more}
		revealTitle=""
	/>
{/each}
