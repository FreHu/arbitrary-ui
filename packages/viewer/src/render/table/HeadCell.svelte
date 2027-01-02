<script lang="ts">
	// Shows a column's heading: its name and marks, the sort button and arrow, the filter's funnel,
	// the value distribution, how its values divide up, and the edge to drag its width by.
	import { hiddenText } from '../HiddenText.svelte';
	import { sumText } from '../SumText.svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { listPathOf } from '@arbitrary-ui/core/infer/added-columns';
	import { isPrimitive, type ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import { keyTooltip } from '@arbitrary-ui/core/infer/values';
	import IconCalculator from '~icons/lucide/calculator';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconChevronUp from '~icons/lucide/chevron-up';
	import IconCircleQuestionMark from '~icons/lucide/circle-question-mark';
	import IconCornerDownRight from '~icons/lucide/corner-down-right';
	import IconTriangleAlert from '~icons/lucide/triangle-alert';
	import { NEW_COLUMN, type ColumnModel } from './column-model.svelte';
	import type { ColumnWidths } from './column-widths.svelte';
	import { hoverKey } from '../hover-key';
	import type { PinOffsets } from './pins.svelte';
	import RenameField from './RenameField.svelte';
	import type { RowView } from './row-view.svelte';
	import type { RowSelection } from './selection.svelte';
	import SpriteIcon from '../SpriteIcon.svelte';
	import type { TableMenus } from './table-menus.svelte';
	import { ARIA_SORT } from './table-view';
	import { tooltip } from '../tooltip.svelte.ts';
	import ValueDistribution from './ValueDistribution.svelte';
	import {
		chipTone,
		type DistributionPick,
		type EdgeText
	} from './value-distribution';

	let {
		c,
		i,
		colIndex,
		cm,
		rv,
		sel,
		menus,
		widths,
		pins,
		calculated,
		derivedNote,
		distributions,
		count,
		edgeText,
		onpick,
		onfilter
	}: {
		c: ColumnKey;
		/** Holds the column's place among the table's columns. */
		i: number;
		/** Gives its place among all the columns, from 1, where only some are drawn. */
		colIndex?: number;
		cm: ColumnModel;
		rv: RowView;
		sel: RowSelection;
		menus: TableMenus;
		widths: ColumnWidths;
		pins: PinOffsets;
		/** Lists columns the caller calculated: marked as such. */
		calculated?: ColumnKey[];
		/** Says why the column isn't in the data as such: converted, calculated, or added from inside a field. */
		derivedNote: (c: ColumnKey) => string | undefined;
		/** Tells whether the table has rows enough for the value distribution under its headings. */
		distributions: boolean;
		count: (n: number) => string;
		/** Writes a value distribution bar's edge: an amount as shown in its column, a time as its day. */
		edgeText: (c: ColumnKey, ...edge: Parameters<EdgeText>) => string;
		/** Filters to what was clicked in the value distribution. */
		onpick: (c: ColumnKey, p: DistributionPick) => void;
		/** Opens the column's filter under its funnel. */
		onfilter: (e: MouseEvent, c: ColumnKey) => void;
	} = $props();

	const filters = $derived(rv.filters);
	const pa = $derived(pins.attrs(c));
	const pinSide = $derived(cm.pinSide(c));
	/** Finds the column's place in the sort, from 0; -1 when the rows aren't sorted by it. */
	const sortAt = $derived(rv.sortKeys.findIndex((k) => k.column === c));
	/** Tells whether the file has the column yet: one still being named has nothing to sort, filter or pick. */
	const isNew = $derived(c === NEW_COLUMN);
	/** Turns the name into a field; not where the column can't be named, nor where it is one already. */
	const rename = () => {
		if (menus.headingField(c) || !menus.renameEdit(c)) return false;
		menus.renaming = c;
		return true;
	};
	/** Says what's wrong with the column's formula where it can't run. */
	const broken = $derived(
		cm.brokenFormulas.has(c)
			? rv.allFormulaProblems.find((p) => p.name === c)?.text
			: undefined
	);
</script>

<th
	data-key={c}
	data-pin-start={pinSide === 'start' ? c : undefined}
	data-pin-end={pinSide === 'end' ? c : undefined}
	style={pa.style}
	style:min-width={widths.minWidth(c)}
	style:width={widths.widthOf(c)}
	class={[
		`au-th head-cell ${pa.class}`,
		{
			'au-sized': !!widths.widthOf(c),
			'au-picked-column': sel.columns.has(c),
			'au-th-num': cm.numeric[i],
			'au-formula-invalid': !!broken,
			'au-source-language': rv.sourceLanguage === c
		}
	]}
	oncontextmenu={isNew ? undefined : (e) => menus.columnMenu(e, c)}
	{@attach hoverKey('F2', rename)}
	dir={cm.numeric[i] ? undefined : 'auto'}
	aria-colindex={colIndex}
	aria-sort={rv.activeSort?.column === c
		? ARIA_SORT[rv.activeSort.dir]
		: undefined}
>
	{#if rv.sourceLanguage === c}
		<!-- A line along the heading's foot, which takes no width; the name's tooltip explains it. -->
		<span
			class="au-source-line"
			role="img"
			aria-label={t('table.sourceLanguage')}
		></span>
	{/if}
	<!-- One row on the heading's baseline; its icons center on the capitals (.line-icon). -->
	<span class="heading">
		{#if sel.on}
			<!-- Picks the column for copying, as a row's checkbox picks the row. -->
			<input
				type="checkbox"
				class="checkbox au-pick-column"
				aria-label={t('table.pickColumn', { column: cm.labelOf(c) })}
				disabled={isNew}
				checked={sel.columns.has(c)}
				onclick={(e) => sel.pickColumn(e, c)}
			/>
		{/if}
		<!-- Required columns no row holds have no cells: the header names them. -->
		{#if cm.missingColumns && c === cm.columns[0]}
			<span
				class="au-invalid au-missing-columns"
				role="img"
				{@attach tooltip(() => cm.missingColumns)}
				aria-label={cm.missingColumns}
			></span>
		{/if}
		{const field = $derived(menus.headingField(c))}
		{#if field}
			<RenameField
				edit={field.edit}
				ondone={field.done}
			/>
		{:else}
			{#if cm.isFormula(c)}
				<!-- A formula's mark opens it in the formula row. -->
				<button
					class="au-formula-open formula-open"
					aria-label={t('formula.editColumn')}
					{@attach tooltip(() =>
						t('formula.markTitle', {
							formula: cm.compute?.[c] ?? ''
						})
					)}
					onclick={() => menus.formulas.focus(c)}
				>
					<IconCalculator
						class="au-derived derived line-icon"
						aria-hidden="true"
					/>
				</button>
			{/if}
			<button
				class="au-th-sort"
				onkeydown={(e) => {
					if (e.key === 'F2') rename();
				}}
				onclick={(e) => (e.shiftKey ? rv.addSort(c) : rv.toggleSort(c))}
				{@attach tooltip(
					() =>
						[
							cm.columnOptions.get(c)?.description,
							keyTooltip(c, cm.headers[i]),
							derivedNote(c),
							rv.sourceLanguage === c && t('table.sourceLanguageTitle')
						]
							.filter(Boolean)
							.join('\n') || undefined
				)}
			>
				{#if !cm.isFormula(c) && (cm.addedColumns.includes(c) || cm.convertedFrom.has(c) || calculated?.includes(c))}
					<!-- Not in the data as such: added from inside a field, calculated, or converted. -->
					{const Mark = $derived(
						cm.convertedFrom.has(c) || calculated?.includes(c) || listPathOf(c)
							? IconCalculator
							: IconCornerDownRight
					)}
					<Mark
						class="au-derived derived line-icon"
						aria-label={Mark === IconCalculator
							? t('table.calculated')
							: t('table.fromNestedField')}
					/>
				{/if}
				{@render sumText(cm.headers[i], hiddenText)}
				{#if broken}
					<!-- A formula that can't run: its column stays, empty, for the formula row to fix it in. -->
					<span
						class="au-formula-broken"
						role="img"
						{@attach tooltip(() => broken)}
						aria-label={broken}
					>
						<IconTriangleAlert
							class="currency-warning line-icon"
							aria-hidden="true"
						/>
					</span>
				{/if}
				{#if cm.unclear[i]}
					<span
						class="au-unclear-unit"
						role="img"
						{@attach tooltip(() => cm.unclear[i])}
						aria-label={cm.unclear[i]}
					>
						<IconCircleQuestionMark
							class="unclear line-icon"
							aria-hidden="true"
						/>
					</span>
				{/if}
				{#if sortAt >= 0}
					{const Arrow = $derived(
						rv.sortKeys[sortAt].dir === 'asc' ? IconChevronUp : IconChevronDown
					)}
					<Arrow
						class="sort-arrow line-icon"
						aria-hidden="true"
					/>
					<!-- Sorted by several columns: each one's place in the sort. -->
					{#if rv.sortKeys.length > 1}
						<span
							class="au-sort-place"
							{@attach tooltip(() =>
								sortAt > 0 ? t('table.sortsTies') : undefined
							)}
						>
							{count(sortAt + 1)}
						</span>
					{/if}
					{#if rv.mixes(c)}
						{const by = $derived(
							rv.mixedMoney(c)
								? t('table.sortedByCurrency')
								: t('table.sortedByUnit')
						)}
						<span
							class="au-sorted-by-currency"
							role="img"
							{@attach tooltip(() => by)}
							aria-label={by}
						>
							<IconTriangleAlert
								class="currency-warning line-icon"
								aria-hidden="true"
							/>
						</span>
					{/if}
				{/if}
			</button>
		{/if}
		<!-- The column's menu, at the heading's end whatever its alignment: ⋮ while the heading is
		     hovered or focused, a funnel that stays while the column filters. Its slot takes no room
		     until then: the button lies over the heading's end. -->
		{#if !isNew}<span
				class={['au-th-menu', { 'au-th-menu-on': filters.shown.has(c) }]}
			>
				<button
					class={['au-th-filter', { 'au-th-filter-on': filters.shown.has(c) }]}
					{@attach tooltip(() =>
						filters.shown.has(c)
							? t('table.filteredBy', {
									filter: filters.describe(c, filters.shown.get(c)!)
								})
							: t('filter.title', { column: cm.headers[i] })
					)}
					aria-haspopup="dialog"
					aria-label={t('filter.title', { column: cm.headers[i] })}
					onclick={(e) => onfilter(e, c)}
				>
					<SpriteIcon
						name={filters.shown.has(c) ? 'funnel' : 'ellipsis-vertical'}
						class="funnel"
					/>
				</button>
			</span>{/if}
	</span>
	<!-- Amounts in several currencies or units get no bars: 1,000 CZK and 1,000 USD aren't the same height. -->
	{#if distributions && !isNew && !rv.mixes(c)}
		{const counted = $derived(filters.distributionOf(c))}
		{#if counted}
			<ValueDistribution
				distribution={counted}
				valueText={(v) =>
					isPrimitive(v.sample) ? cm.formatted(c, v.sample).text : v.key}
				edgeText={(...edge) => edgeText(c, ...edge)}
				toneOf={(v) => chipTone(cm.formatted(c, v.sample))}
				onpick={(p) => onpick(c, p)}
			/>
		{/if}
	{/if}
	<!-- Drag to size the column; a double-click sizes it to its content again. -->
	<span
		class={[
			'au-resize',
			{
				'au-resize-start': pinSide === 'end',
				'au-resizing': widths.resizing === c
			}
		]}
		aria-hidden="true"
		{@attach tooltip(() => t('table.resizeTitle'))}
		onpointerdown={(e) => widths.startResize(e, c)}
		ondblclick={() => widths.reset(c)}
	></span>
</th>

<style>
	@layer reset, base, components;
	@layer components {
		/* As wide as the heading, so the menu's slot can sit at its end. */
		.heading {
			display: flex;
			align-items: baseline;
		}
		.head-cell :global(.derived) {
			color: var(--color-info);
		}
		.head-cell :global(.sort-arrow) {
			color: var(--color-accent);
		}
		/* In the heading's flex line, on the text's baseline by its bottom: down to the capitals' middle. */
		.au-pick-column {
			position: relative;
			top: calc(6.5px - 0.5cap);
			margin-inline-end: 0.375rem;
			font: inherit;
		}
		/* A formula that can't run: its name in the color of what's wrong, over its empty cells. */
		.au-formula-invalid {
			color: var(--color-bad-ink);
		}
		.formula-open {
			/* WCAG 2.5.8's least target, beside the sort button; taken back from the heading's padding above and below. */
			display: inline-flex;
			min-width: 24px;
			min-height: 24px;
			align-items: center;
			justify-content: center;
			margin-block: -6px;
			margin-inline-end: 0.125rem;
		}
		.au-sort-place {
			margin-inline-start: -0.15em;
			color: var(--color-accent);
			font-size: 0.75em;
			font-variant-numeric: tabular-nums;
		}
		.head-cell :global(.currency-warning) {
			color: var(--color-warn);
		}
		.head-cell :global(.unclear) {
			color: var(--color-faint);
		}
		.head-cell :global(.funnel) {
			width: 0.875em;
			height: 0.875em;
		}
	}
</style>
