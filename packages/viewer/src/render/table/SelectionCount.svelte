<!-- Says "N of M selected" with the count in bold, for a selection bar. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter } from '../context';

	let {
		selected,
		total
	}: {
		selected: number;
		/** Counts what could be picked: every row, or every tile. */
		total: number;
	} = $props();

	const count = countFormatter();
	/** Splits the sentence around the count, which is bold: the text before it and after. */
	const text = $derived(
		t('table.selectedOf', {
			selected: '\u0001',
			total: count(total)
		}).split('\u0001')
	);
</script>

<span class="selected">
	{text[0]}<strong class="selected-count">{count(selected)}</strong>{text[1]}
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.selected {
			font-variant-numeric: tabular-nums;
		}
		.selected-count {
			font-weight: 600;
			color: var(--color-ink-soft);
		}
	}
</style>
