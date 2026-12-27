<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { CsvProblems } from '@arbitrary-ui/core/infer/formats/csv';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { csvWarnings } from '@arbitrary-ui/core/input/file-warnings';
	import type { CellChoices } from '../document/cell-choices';
	import PlacesStrip from './PlacesStrip.svelte';

	/**
	 * Shows strips above a CSV table about what in its text is out of place (csvWarnings): rows shown as
	 * written past a stray quote, the row whose quote is never closed (its last cell holding the rest of the
	 * file), rows with more fields than the header, rows after the header written again, a first line read as
	 * data for want of a header; or why a file named as CSV is shown as its grid of cells. Each names the
	 * lines. A line's path is a row of the CSV, whatever the document is shown as: `onreveal` finds it as
	 * one.
	 */
	let {
		problems,
		header,
		locale,
		onreveal
	}: {
		problems: CsvProblems;
		/** Reads the first line as the header, from the strip that says it was read as data; unset, that strip names the option. */
		header?: CellChoices['header'];
		locale?: string;
		/** Shows the row at `path` in the source, `from` the button clicked; unset where the host has none to show. */
		onreveal?: (path: Path, from: Element) => void;
	} = $props();

	const warnings = $derived(
		csvWarnings(problems, {
			locale,
			// No button reads the first line of one table of several: the option does.
			header: header && {
				advised: !problems.noHeader,
				stated: header.stated
			}
		})
	);
</script>

{#each warnings as w (w.kind)}
	<PlacesStrip
		kind={w.kind}
		intro={w.intro}
		places={w.places}
		more={w.more}
		revealTitle={t('document.quoteLineTitle')}
		action={w.kind === 'no-header' && header && problems.noHeader
			? { label: t('document.useFirstLine'), onclick: header.toggle }
			: undefined}
		{onreveal}
	/>
{/each}
