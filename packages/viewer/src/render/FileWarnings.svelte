<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { FileWarning } from '@arbitrary-ui/core/input/file-warnings';
	import PlacesStrip from './PlacesStrip.svelte';

	/**
	 * Shows what is wrong with files, a strip each, under the file's name where the words don't give it.
	 * A place is a button where `onreveal` can show it: an exported page has no text, so it only names them.
	 */
	let {
		warnings,
		fold,
		onreveal
	}: {
		warnings: readonly FileWarning[];
		/** Counts the places a strip shows until a click on how many more there are; unset, it shows every one it is given. */
		fold?: number;
		/** Shows the row at `path` in the source, `from` the button clicked. */
		onreveal?: (path: Path, from: Element) => void;
	} = $props();
</script>

{#each warnings as w, i (i)}
	<PlacesStrip
		kind={w.kind}
		intro={w.file ? `${w.file}: ${w.intro}` : w.intro}
		places={w.places}
		more={w.more}
		note={w.note}
		{fold}
		revealTitle={onreveal ? t('document.quoteLineTitle') : ''}
		{onreveal}
	/>
{/each}
