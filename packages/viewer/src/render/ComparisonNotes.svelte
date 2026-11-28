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
		passed,
		fields,
		rules
	}: {
		/** Counts the lines or items with a difference the rules let pass. */
		passed: number;
		fields: readonly AlwaysDiffering[];
		rules: ComparisonRules;
	} = $props();
	const s = settings();
	const count = countFormatter();
</script>

{#if passed}
	<div
		class="au-rules-passed banner note screen-only"
		role="status"
	>
		{t('compare.passedCount', { count: passed, n: count(passed) })}
	</div>
{/if}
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
