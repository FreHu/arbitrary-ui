<script lang="ts">
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import { PIN_INDEX, PIN_SELECT, type Strip, type Total } from './table-view';
	import { t as tr } from '@arbitrary-ui/core/i18n/language.svelte';

	/** The footer row: each column's total, labelled, sticking to the bottom while rows scroll. */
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
		/** Per column, in order; undefined where a column has no total. */
		totals: (Total | undefined)[];
		/** Per column: whether it holds numbers, which line up right. */
		numeric: boolean[];
		selecting: boolean;
		showIndex: boolean;
		/** Sticky `left` and `right` of a pinned cell (see PinOffsets). */
		pin: (key: ColumnKey) => string | undefined;
		pinRight: (key: ColumnKey) => string | undefined;
		lastPinned: ColumnKey | undefined;
		firstPinnedRight: ColumnKey | undefined;
		aggLabel: (fn: Total['fn'], column: ColumnKey) => string;
		oncontextmenu: (e: MouseEvent, column: ColumnKey) => void;
	} = $props();

	/** Numbers, and counts of anything, line up right. */
	const alignRight = (i: number, t: Total | undefined) =>
		numeric[i] || t?.fn === 'count' || t?.fn === 'distinct';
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
		class="au-tf px-3 py-1.5 font-medium whitespace-nowrap tabular-nums"
		class:text-right={alignRight(i, t)}
		title={t?.mixed ? tr('table.mixedCurrenciesTotal') : undefined}
	>
		{#if t}
			<!-- Flex, so the formatter's line breaks add no spaces. -->
			<span class="inline-flex items-baseline gap-1">
				<span
					class="text-[10px] font-normal tracking-wide text-muted uppercase"
				>
					{#if t.fn === 'sum'}
						<!-- As a sum's column is named: Σ Revenue. -->
						<abbr
							class="text-xs no-underline"
							title={aggLabel(t.fn, c)}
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
						class="au-delta text-xs font-normal {t.delta.up
							? 'text-emerald-700 dark:text-emerald-400'
							: 'text-red-700 dark:text-red-400'}"
					>
						{t.delta.text}
					</span>
				{/if}
				{#if t.mixed}
					<span
						class="text-[10px] font-normal text-amber-600 dark:text-amber-400"
					>
						{tr('table.mixedTotal')}
					</span>
				{/if}
			</span>
		{/if}
	</td>
{/snippet}

<tfoot class="au-tfoot bg-subtle">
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
				class="au-gap p-0"
				aria-hidden="true"
			></td>{/if}
		{#each strip.shown as c, j (c)}
			{@render total(c, strip.start + j)}
		{/each}
		{#if strip.after > 0}<td
				class="au-gap p-0"
				aria-hidden="true"
			></td>{/if}
		{#each strip.trail as c, j (c)}
			{@render total(c, strip.trailStart + j)}
		{/each}
	</tr>
</tfoot>
