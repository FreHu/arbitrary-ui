<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { AlwaysDiffering } from '@arbitrary-ui/core/infer/compare-suggest';
	import AlwaysDifferBar from './AlwaysDifferBar.svelte';
	import type { ComparisonRules } from './comparison-rules.svelte';
	import { countFormatter, settings } from './context';

	/**
	 * Says, above a comparison, what decides its differences that the reader may not have set here: the
	 * rules an aui file brings, and the fields that always differ, offered to leave out.
	 */
	let {
		fields,
		rules
	}: {
		fields: readonly AlwaysDiffering[];
		rules: ComparisonRules;
	} = $props();
	const s = settings();
	const count = countFormatter();
</script>

{#if s.rulesFrom?.count}
	<div
		class="au-rules-from banner note screen-only"
		role="status"
	>
		{t('compare.rulesFrom', {
			file: s.rulesFrom.name,
			count: s.rulesFrom.count,
			n: count(s.rulesFrom.count)
		})}
	</div>
{/if}
<AlwaysDifferBar
	{fields}
	{rules}
/>
