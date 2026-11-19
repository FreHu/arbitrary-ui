<script lang="ts">
	import { tooltip } from './tooltip';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import { PIN_INDEX, PIN_SELECT, type Strip, type Total } from './table-view';
	import { t as tr } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter } from './context';

	/** Shows the footer row: each column's total, labelled, sticking to the bottom while rows scroll. */
	let {
		strip,
		totals,
		numeric,
		selecting,
		showIndex,
		pin,
		pinRight,
		lastPinned,
		firstPinnedRight,
		aggLabel,
		oncontextmenu
	}: {
		strip: Strip;
		/** Holds the totals per column, in order; undefined where a column has no total. */
		totals: (Total | undefined)[];
		/** Tells per column whether it holds numbers, which line up right. */
		numeric: boolean[];
		selecting: boolean;
		showIndex: boolean;
		/** Gives the sticky `left` and `right` of a pinned cell (see PinOffsets). */
		pin: (key: ColumnKey) => string | undefined;
		pinRight: (key: ColumnKey) => string | undefined;
		lastPinned: ColumnKey | undefined;
		firstPinnedRight: ColumnKey | undefined;
		aggLabel: (fn: Total['fn'], column: ColumnKey) => string;
		oncontextmenu: (e: MouseEvent, column: ColumnKey) => void;
	} = $props();

	const count = countFormatter();

	/** Numbers, and counts of anything, line up right. */
	const alignRight = (i: number, t: Total | undefined) =>
		numeric[i] || t?.fn === 'count' || t?.fn === 'distinct';
	/** Says why a total isn't the plain sum of what shows above it: mixed currencies, cells left out. */
	function totalTitle(t: Total | undefined) {
		if (t?.mixed) return tr('table.mixedCurrenciesTotal');
		if (t?.leftOut)
			return tr('table.totalLeftOut', {
				count: t.leftOut,
				n: count(t.leftOut)
			});
		return undefined;
	}
</script>

{#snippet total(c: ColumnKey, i: number)}
	{@const t = totals[i]}
	<td
		data-key={c}
		class:pinned={!!(pin(c) || pinRight(c))}
		class:pin-edge={c === lastPinned}
		class:pin-edge-right={c === firstPinnedRight}
		style:left={pin(c)}
		style:right={pinRight(c)}
		data-aggregate={t?.fn}
		oncontextmenu={(e) => oncontextmenu(e, c)}
		class="au-tf total"
		class:right={alignRight(i, t)}
		use:tooltip={totalTitle(t)}
	>
		{#if t}
			<!-- Flex, so the formatter's line breaks add no spaces. -->
			<span class="parts">
				<span class="aggregate">
					{#if t.fn === 'sum'}
						<!-- As a sum's column is named: Σ Revenue. -->
						<abbr
							class="sum"
							use:tooltip={aggLabel(t.fn, c)}
						>
							{tr('table.sumSign')}
						</abbr>
					{:else}
						{aggLabel(t.fn, c)}
					{/if}
				</span>
				<span>{t.text}</span>
				{#if t.delta}
					<span
						class="au-delta delta"
						class:up={t.delta.up}
					>
						{t.delta.text}
					</span>
				{/if}
				{#if t.mixed}
					<span class="mixed">
						{tr('table.mixedTotal')}
					</span>
				{/if}
			</span>
		{/if}
	</td>
{/snippet}

<tfoot class="au-tfoot foot">
	<tr>
		{#if selecting}<td
				class:pinned={!!pin(PIN_SELECT)}
				style:left={pin(PIN_SELECT)}
			></td>{/if}
		{#if showIndex}<td
				class:pinned={!!pin(PIN_INDEX)}
				style:left={pin(PIN_INDEX)}
			></td>{/if}
		{#each strip.lead as c, i (c)}
			{@render total(c, i)}
		{/each}
		{#if strip.before > 0}<td
				class="au-gap skipped"
				aria-hidden="true"
			></td>{/if}
		{#each strip.shown as c, j (c)}
			{@render total(c, strip.start + j)}
		{/each}
		{#if strip.after > 0}<td
				class="au-gap skipped"
				aria-hidden="true"
			></td>{/if}
		{#each strip.trail as c, j (c)}
			{@render total(c, strip.trailStart + j)}
		{/each}
	</tr>
</tfoot>

<style>
	@layer reset, base, components;
	@layer components {
		.foot {
			background-color: var(--color-subtle);
		}
		.total {
			padding: 0.375rem 0.75rem;
			font-weight: 500;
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
			text-decoration-line: none;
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
		.mixed {
			font-size: 10px;
			font-weight: 400;
			color: var(--color-warn);
		}
		.skipped {
			padding: 0;
		}
	}
</style>
