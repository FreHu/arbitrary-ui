<script lang="ts">
	import { tooltip } from './tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { toleranceFromText } from '@arbitrary-ui/core/infer/aui';
	import { TOGGLES, type ComparisonRules } from './comparison-rules.svelte';
	import { below, floating } from './floating';

	/**
	 * Offers a comparison's "Ignore…" button and its menu: letter case, spaces at the ends of text, the
	 * order of lists, small differences in numbers. Fields not compared go in the options.
	 */
	let { rules }: { rules: ComparisonRules } = $props();

	/** Holds where the popup opens; undefined while it's closed. */
	let at = $state<{ x: number; y: number }>();
	let button = $state<HTMLButtonElement>();
	const labels = {
		ignoreCase: 'compare.ignoreCase',
		trim: 'compare.trim',
		unordered: 'compare.unordered'
	} as const;
</script>

<button
	bind:this={button}
	class="au-compare-menu tool-button toggle"
	aria-expanded={at !== undefined}
	use:tooltip={t('compare.ignoreTitle')}
	onclick={() => (at = at ? undefined : below(button!))}
>
	{t('compare.ignore')}
	{#if rules.count}
		<span class="badge count">{rules.count}</span>
	{/if}
</button>
{#if at}
	<div
		use:floating={{
			...at,
			anchor: button,
			onclose: () => (at = undefined),
			focus: 'input'
		}}
		class="popup menu"
		role="dialog"
		aria-label={t('compare.ignoreMenu')}
	>
		{#each TOGGLES as k (k)}
			<label class="check-label">
				<input
					type="checkbox"
					class="checkbox"
					checked={!!rules.current[k]}
					onchange={(e) => rules.set(k, e.currentTarget.checked)}
				/>
				{t(labels[k])}
			</label>
		{/each}
		<label class="tolerance">
			{t('compare.tolerance')}
			<input
				inputmode="decimal"
				class="form-control"
				use:tooltip={t('compare.toleranceTitle')}
				value={rules.current.tolerance ?? ''}
				onchange={(e) =>
					rules.set('tolerance', toleranceFromText(e.currentTarget.value))}
			/>
		</label>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.toggle {
			display: inline-flex;
			flex-shrink: 0;
			align-items: center;
			gap: 0.25rem;
		}
		.count {
			padding-inline: 0.25rem;
			font-variant-numeric: tabular-nums;
		}
		.menu {
			display: flex;
			width: 16rem;
			flex-direction: column;
			gap: 0.5rem;
			padding: 0.75rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.tolerance {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
		}
	}
</style>
