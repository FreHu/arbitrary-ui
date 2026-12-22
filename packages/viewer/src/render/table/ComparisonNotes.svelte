<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { AlwaysDiffering } from '@arbitrary-ui/core/infer/compare-suggest';
	import AlwaysDifferBar from './AlwaysDifferBar.svelte';
	import LeftOutNotes from './LeftOutNotes.svelte';
	import type { ComparisonRules } from './comparison-rules.svelte';
	import { countFormatter, settings } from '../context';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { Comparison } from './comparison';
	import { formatList } from '@arbitrary-ui/core/i18n/intl';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';

	/**
	 * Says, above a comparison, what decides its differences that the reader may not have set here: the
	 * rules an aui file brings, a rule whose path matches nothing or whose key can't be one, and the fields that always differ,
	 * offered to leave out.
	 */
	let {
		comparison,
		path,
		fields,
		keyNotes = [],
		rules
	}: {
		/** Says which expected changes didn't happen, how many differences the rules let pass, and what doesn't count as one. */
		comparison: Comparison;
		/** Locates the comparison in the document: at its top it is of the files opened. */
		path: Path;
		fields: readonly AlwaysDiffering[];
		/** Says why each key stated for a list can't be used, and what matches its items instead. */
		keyNotes?: readonly string[];
		rules: ComparisonRules;
	} = $props();
	const s = settings();
	const count = countFormatter();
	const missed = $derived(comparison.missed);
	const passed = $derived(comparison.passedCount);
</script>

{#if missed.length}
	<div
		class="au-expected-missed banner note screen-only"
		role="status"
	>
		{t('compare.missed', {
			count: missed.length,
			n: count(missed.length),
			items: formatList(
				s.format.locale,
				'conjunction',
				missed.map((m) => `${m.key} ${keyLabel(m.field, s.format)}`)
			)
		})}
	</div>
{/if}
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
		{s.rulesFrom.names.length > 1
			? t('compare.rulesFromFiles', {
					files: formatList(s.format.locale, 'conjunction', s.rulesFrom.names),
					count: s.rulesFrom.count,
					n: count(s.rulesFrom.count)
				})
			: t('compare.rulesFrom', {
					file: s.rulesFrom.names[0],
					count: s.rulesFrom.count,
					n: count(s.rulesFrom.count)
				})}
	</div>
{/if}
<LeftOutNotes />
{#if comparison.sameText}
	<div
		class="au-same-text banner note"
		role="status"
	>
		{t('compare.sameText', {
			count: comparison.sameText,
			n: count(comparison.sameText)
		})}
	</div>
{/if}
{#if comparison.alike && s.rulesFrom?.textsDiffer && !path.length}
	<div
		class="au-same-data banner note"
		role="status"
	>
		{t('compare.sameData')}
	</div>
{/if}
{#each rules.unmatched as { key, hint } (key)}
	<div
		class="au-rule-unmatched banner warn screen-only"
		role="status"
	>
		{hint
			? t('compare.unmatchedRuleHint', { path: key, hint })
			: t('compare.unmatchedRule', { path: key })}
	</div>
{/each}
{#each keyNotes as note (note)}
	<div
		class="au-key-unused banner warn screen-only"
		role="status"
	>
		{note}
	</div>
{/each}
<AlwaysDifferBar
	{fields}
	{rules}
/>
