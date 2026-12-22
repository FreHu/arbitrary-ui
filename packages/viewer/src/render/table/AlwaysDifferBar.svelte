<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatList } from '@arbitrary-ui/core/i18n/intl';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { settings } from '../context';
	import type { ComparisonRules } from './comparison-rules.svelte';
	import type { AlwaysDiffering } from '@arbitrary-ui/core/infer/compare-suggest';

	/**
	 * Says, above a comparison, which fields differ wherever they are compared, and offers to leave them
	 * out: a request's id or the time a response was made hide the differences that matter. It never
	 * sets a rule by itself; Keep comparing hides it until the comparison is shown again.
	 */
	let {
		fields,
		rules
	}: {
		/** Names the fields, by their names in the data, each with why it is offered. */
		fields: readonly AlwaysDiffering[];
		/** Holds the comparison's rules, which Don't compare them sets. */
		rules: ComparisonRules;
	} = $props();
	const s = settings();

	let kept = $state(false);
	/** Says, for each reason, which fields it holds for: one sentence each. */
	const said = $derived(
		(['times', 'ids', 'everyCall'] as const).flatMap((why) => {
			const names = fields
				.filter((f) => f.why === why)
				.map((f) => keyLabel(f.field, s.format));
			if (!names.length) return [];
			const values = {
				fields: formatList(s.format.locale, 'conjunction', names),
				count: names.length
			};
			return [
				{
					times: () => t('compare.timesEveryItem', values),
					ids: () => t('compare.idsEveryItem', values),
					everyCall: () => t('compare.changesEveryCall', values)
				}[why]()
			];
		})
	);
</script>

{#if fields.length && !kept}
	<div
		class="au-always-differ banner note screen-only bar"
		role="status"
	>
		<div class="message">
			{said.join(' ')}
		</div>
		<button
			class="link apply"
			onclick={() => rules.leaveOut(fields.map((f) => f.field))}
		>
			{t('compare.alwaysDifferApply', { count: fields.length })}
		</button>
		<button
			class="link"
			onclick={() => (kept = true)}
		>
			{t('compare.alwaysDifferKeep')}
		</button>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.bar {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.75rem;
		}
		.message {
			flex: 1;
			min-width: 12rem;
		}
		.apply {
			font-weight: var(--weight-medium);
		}
	}
</style>
