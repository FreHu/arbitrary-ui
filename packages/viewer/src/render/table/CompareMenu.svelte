<script lang="ts">
	import { tooltip } from '../tooltip.svelte.ts';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { toleranceFromText } from '@arbitrary-ui/core/infer/aui';
	import { TOGGLES, type ComparisonRules } from './comparison-rules.svelte';
	import { below, floating } from '../floating';
	import type { NameLabel } from './comparison-labels';
	import { parsePattern } from '@arbitrary-ui/core/infer/aui';
	import { settings } from '../context';
	import { ruleSummary } from './compare-field-items';
	import IconX from '~icons/lucide/x';

	/**
	 * Offers a comparison's "Ignore…" button and its menu: letter case, spaces at the ends of text, the
	 * order of lists, small differences in numbers. Below, the rules on single fields, each with a way to
	 * take it away; a field's own menu sets them.
	 */
	let {
		rules,
		label
	}: {
		rules: ComparisonRules;
		/** Names a field as the comparison does. */
		label: NameLabel;
	} = $props();
	const s = settings();
	/** Names a rule's key as the table does: a field by its label, a path as written. */
	const fieldName = (key: string) =>
		parsePattern(key) === undefined ? label(key) : key;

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
	aria-haspopup="dialog"
	aria-expanded={at !== undefined}
	{@attach tooltip(() =>
		t('compare.ignoreTitle', { keeps: s.savesView ? 'yes' : 'no' })
	)}
	onclick={() => (at = at ? undefined : below(button!))}
>
	{t('compare.ignore')}
	{#if rules.count}
		<span class="badge count">{rules.count}</span>
	{/if}
</button>
{#if at}
	<div
		{@attach floating(() => ({
			...at!,
			anchor: button,
			onclose: () => (at = undefined),
			focus: 'input'
		}))}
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
				{@attach tooltip(() => t('compare.toleranceTitle'))}
				value={rules.current.tolerance ?? ''}
				onchange={(e) =>
					rules.set('tolerance', toleranceFromText(e.currentTarget.value))}
			/>
		</label>
		{#if rules.fieldRules.length}
			<div class="fields">
				<div class="heading">{t('compare.fieldsHeading')}</div>
				<ul>
					{#each rules.fieldRules as r (r.key)}
						<li>
							<span class="name">{fieldName(r.key)}</span>
							<span class="rule">
								{ruleSummary(r.compare, s.format.locale)}
								{#if r.unsaved}<span class="unsaved">
										· {t('compare.notSaved')}
									</span>{/if}
							</span>
							<button
								class="remove icon-button"
								aria-label={t('compare.removeRule', {
									field: fieldName(r.key)
								})}
								{@attach tooltip(() =>
									t('compare.removeRule', {
										field: fieldName(r.key)
									})
								)}
								onclick={() => rules.setField(r.key, undefined)}
							>
								<IconX
									class="icon"
									aria-hidden="true"
								/>
							</button>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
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
		.fields {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			padding-top: 0.5rem;
			border-top: 1px solid var(--color-line);
		}
		.heading {
			font-weight: 600;
		}
		.fields li {
			display: grid;
			grid-template-columns: auto 1fr auto;
			align-items: baseline;
			gap: 0.5rem;
		}
		.name {
			font-weight: 600;
			overflow-wrap: anywhere;
		}
		.unsaved,
		.rule {
			color: var(--color-muted);
		}
	}
</style>
