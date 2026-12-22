<script lang="ts">
	import { tooltip } from '../tooltip.svelte.ts';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import {
		PIN_INDEX,
		PIN_SELECT,
		countedOf,
		totalTitle,
		type Strip,
		type Total
	} from './table-view';
	import { t as tr } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter } from '../context';
	import IconSigma from '~icons/lucide/sigma';
	import type { PinOffsets } from './pins.svelte';
	import type { StatedTotal } from './row-view.svelte';

	/**
	 * Shows the footer: each column's total, labeled; under it the totals rows the file writes after
	 * the table, a CSV's, each figure marked where the page's sum of its column isn't it. Sticks to the
	 * bottom while rows scroll.
	 */
	let {
		strip,
		totals,
		stated,
		numeric,
		selecting,
		showIndex,
		pins,
		aggLabel,
		oncontextmenu
	}: {
		strip: Strip;
		/** Holds the totals per column, in order; undefined where a column has no total, or none has. */
		totals?: (Total | undefined)[];
		/** Holds the file's own totals rows, each a cell per column in order (RowView.stated). */
		stated?: (StatedTotal | undefined)[][];
		/** Tells per column whether it holds numbers, which line up right. */
		numeric: boolean[];
		selecting: boolean;
		showIndex: boolean;
		/** Gives each cell the classes and style that make it stick (see PinOffsets). */
		pins: PinOffsets;
		aggLabel: (fn: Total['fn'], column: ColumnKey) => string;
		oncontextmenu: (e: MouseEvent, column: ColumnKey) => void;
	} = $props();

	const count = countFormatter();

	/** Numbers, and counts of anything, line up right. */
	const alignRight = (i: number, t: Total | undefined) =>
		numeric[i] || t?.fn === 'count' || t?.fn === 'distinct';
</script>

{#snippet total(c: ColumnKey, i: number)}
	{const t = $derived(totals?.[i])}
	{const pa = $derived(pins.attrs(c))}
	<td
		data-key={c}
		data-aggregate={t?.fn}
		oncontextmenu={(e) => oncontextmenu(e, c)}
		class={[
			`au-tf total ${pa.class}`,
			{ right: alignRight(i, t), 'au-tf-num': numeric[i] }
		]}
		style={pa.style}
		{@attach tooltip(() => t && totalTitle(t, aggLabel(t.fn, c), count))}
	>
		{#if t}
			<!-- Flex, so the formatter's line breaks add no spaces. -->
			<span class="parts">
				<span class="aggregate">
					{#if t.fn === 'sum'}
						<!-- As a sum's column is named: ∑ Revenue. -->
						<span
							class="sum"
							role="img"
							aria-label={aggLabel(t.fn, c)}
							{@attach tooltip(() => aggLabel(t.fn, c))}
						>
							<IconSigma
								class="line-icon"
								aria-hidden="true"
							/>
						</span>
					{:else}
						{aggLabel(t.fn, c)}
					{/if}
				</span>
				<span>{t.text}</span>
				{#if t.leftOut}
					<span class="au-counted">{countedOf(t.leftOut, count)}</span>
				{/if}
				{#if t.delta}
					<span class={['au-delta delta', { up: t.delta.up }]}>
						{t.delta.text}
					</span>
				{/if}
			</span>
		{/if}
	</td>
{/snippet}

{#snippet given(line: (StatedTotal | undefined)[], c: ColumnKey, i: number)}
	{const cell = $derived(line[i])}
	{const pa = $derived(pins.attrs(c))}
	<td
		data-key={c}
		class={[
			`au-tf au-tf-stated stated ${pa.class}`,
			{
				right: numeric[i],
				'au-tf-num': numeric[i],
				'au-tf-differs': !!cell?.differs,
				differs: !!cell?.differs
			}
		]}
		style={pa.style}
		{@attach tooltip(
			() => cell?.differs && tr('table.statedDiffers', { sum: cell.differs })
		)}
	>
		{cell?.text ?? ''}
	</td>
{/snippet}

<!-- A cell of a footer line: the file's totals row's, given one; else the page's total. -->
{#snippet cellOf(
	c: ColumnKey,
	i: number,
	cells: (StatedTotal | undefined)[] | undefined
)}
	{#if cells}
		{@render given(cells, c, i)}
	{:else}
		{@render total(c, i)}
	{/if}
{/snippet}

<!-- One footer line: the columns as the rows lay them out, with the gaps where columns are scrolled off. -->
{#snippet line(cells?: (StatedTotal | undefined)[])}
	{#if selecting}<td
			class={pins.attrs(PIN_SELECT).class}
			style={pins.attrs(PIN_SELECT).style}
		></td>{/if}
	{#if showIndex}<td
			class={pins.attrs(PIN_INDEX).class}
			style={pins.attrs(PIN_INDEX).style}
		></td>{/if}
	{#each strip.lead as c, i (c)}
		{@render cellOf(c, i, cells)}
	{/each}
	{#if strip.before > 0}<td
			class="au-gap skipped"
			aria-hidden="true"
		></td>{/if}
	{#each strip.shown as c, j (c)}
		{@render cellOf(c, strip.start + j, cells)}
	{/each}
	{#if strip.after > 0}<td
			class="au-gap skipped"
			aria-hidden="true"
		></td>{/if}
	{#each strip.trail as c, j (c)}
		{@render cellOf(c, strip.trailStart + j, cells)}
	{/each}
{/snippet}

<tfoot class="au-tfoot foot">
	{#if totals}
		<tr>{@render line()}</tr>
	{/if}
	{#each stated ?? [] as cells, k (k)}
		<tr
			class="au-stated-totals"
			{@attach tooltip(() => tr('table.statedTotals'))}
		>
			{@render line(cells)}
		</tr>
	{/each}
</tfoot>

<style>
	@layer reset, base, components;
	@layer components {
		.foot {
			background-color: var(--color-subtle);
		}
		.total {
			padding: 0.375rem 0.75rem;
			font-weight: var(--weight-medium);
			white-space: nowrap;
			font-variant-numeric: tabular-nums;
			&.right {
				text-align: right;
			}
		}
		.parts {
			display: inline-flex;
			align-items: baseline;
			gap: 0.25rem;
		}
		.aggregate {
			font-size: 10px;
			font-weight: 400;
			letter-spacing: 0.025em;
			text-transform: uppercase;
			color: var(--color-muted);
		}
		.sum {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.delta {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-weight: 400;
			color: var(--color-removed);
			&.up {
				color: var(--color-added);
			}
		}
		.skipped {
			padding: 0;
		}
		/* The file's own totals: as written, under the page's, in its plain weight. */
		.stated {
			padding: 0.375rem 0.75rem;
			white-space: nowrap;
			font-variant-numeric: tabular-nums;
			&.right {
				text-align: right;
				/* Ends where the rows' numbers do, short of the heading's menu (.au-td-num). */
				padding-inline-end: calc(24px + 0.25rem);
			}
		}
		/* A figure the rows don't add up to: marked as an error is, the page's sum in its tooltip. */
		.differs {
			color: var(--color-bad);
			text-decoration: underline wavy var(--color-bad);
			text-underline-offset: 3px;
		}
	}
</style>
