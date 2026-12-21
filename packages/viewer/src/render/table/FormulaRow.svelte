<script lang="ts">
	// Shows the header's formula row, under the columns' names, across the whole table: one computed
	// column's name and formula, `name = formula`, each in a field to change it in place. With several,
	// the one last opened from its mark, its menu or a chip shows. Sticks under the names, and stays in
	// view while the table scrolls sideways. Its button, or Esc with nothing to put back, closes it.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconX from '~icons/lucide/x';
	import { tooltip } from '../tooltip.svelte.ts';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import type { ColumnModel } from './column-model.svelte';
	import type { FormulaEditing } from './formula-editing.svelte';
	import FormulaCell from './FormulaCell.svelte';
	import FormulaName from './FormulaName.svelte';

	let {
		cm,
		formulas,
		span,
		width,
		locale
	}: {
		cm: ColumnModel;
		formulas: FormulaEditing;
		/** Counts the table's columns, which the row spans. */
		span: number;
		/** Holds the scroll box's width, which the row's content keeps to. */
		width: number;
		/** Formats the counts in the formulas' notes. */
		locale?: string;
	} = $props();

	const names = $derived(formulas.names);
	const shown = $derived(formulas.shownOf(names));
</script>

<tr class="au-formula-row screen-only">
	<td colspan={span}>
		{#if shown !== undefined}
			<div
				class="line"
				style:width={width ? `${width}px` : undefined}
			>
				{#key shown}
					<FormulaName
						name={shown}
						{names}
						labelOf={(c) => cm.labelOf(c as ColumnKey)}
						{formulas}
					/>
					<span
						class="equals"
						aria-hidden="true"
					>
						=
					</span>
					<FormulaCell
						name={shown}
						label={cm.labelOf(shown)}
						formula={cm.compute?.[shown] ?? ''}
						{formulas}
						{locale}
					/>
				{/key}
				<button
					class="tool-button tool-icon-button close"
					aria-label={t('formula.closeRow')}
					{@attach tooltip(() => t('formula.closeRow'))}
					onclick={(e) => formulas.close(e.currentTarget, shown)}
				>
					<IconX aria-hidden="true" />
				</button>
			</div>
		{/if}
	</td>
</tr>

<style>
	@layer reset, base, components;
	@layer components {
		td {
			padding: 0.25rem 0;
		}
		/* Kept in view while the table scrolls sideways: as wide as the box, at its left edge. */
		.line {
			position: sticky;
			left: 0;
			display: flex;
			box-sizing: border-box;
			align-items: start;
			/* Each control a line high: the name's box, New, = and the formula's first line line up. */
			gap: 0.5rem;
			padding-inline: 0.75rem;
		}
		.equals {
			flex: none;
			padding-top: 0.25rem;
			font-family: var(--font-mono);
			color: var(--color-muted);
		}
		.close {
			flex: none;
		}
		.line > :global(.au-formula-slot) {
			flex: 1;
		}
	}
</style>
