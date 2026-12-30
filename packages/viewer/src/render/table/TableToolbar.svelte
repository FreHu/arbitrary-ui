<script lang="ts">
	// Shows the line of tools above a table: the host's own, search, columns, formulas, rows or cards, the …
	// menu, the pager when it sits here, a comparison's and a tree's controls, the filters as chips,
	// and a note on what the table shows. A small table at the top of a document keeps only the way
	// to cards and code (`full` unset).
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import type { Snippet } from 'svelte';
	import IconChevronsDownUp from '~icons/lucide/chevrons-down-up';
	import IconChevronsUpDown from '~icons/lucide/chevrons-up-down';
	import IconChartColumn from '~icons/lucide/chart-column';
	import IconColumns from '~icons/lucide/columns-3';
	import IconEllipsis from '~icons/lucide/ellipsis';
	import IconLayoutDashboard from '~icons/lucide/layout-dashboard';
	import IconSearch from '~icons/lucide/search';
	import IconSquareFunction from '~icons/lucide/square-function';
	import IconX from '~icons/lucide/x';
	import type { ColumnModel } from './column-model.svelte';
	import { countFormatter, settings } from '../context';
	import FilterChips from './FilterChips.svelte';
	import { below } from '../floating';
	import type { RowView } from './row-view.svelte';
	import { arrowsBetweenButtons } from '../tab-keys';
	import { hiddenColumnsTitle } from './table-columns';
	import type { TableMenus } from './table-menus.svelte';
	import TableModes from './TableModes.svelte';
	import { BUTTON, ICON_BUTTON, type TableMode } from './table-view';
	import type { ToolbarNote } from '../toolbar-note.svelte';
	import { tooltip } from '../tooltip.svelte.ts';
	import { composing } from '../typing';

	let {
		full,
		rv,
		cm,
		menus,
		hostTools,
		searchOpen,
		searchInput = $bindable(),
		onopensearch,
		onclosesearch,
		onleave,
		hasModes,
		cardsPerRow,
		fittedCards,
		onmode,
		withTiles,
		moreOn,
		code,
		pager,
		pivot,
		comparisonMenu,
		treeToggle,
		treeMeasure,
		treemapOn = $bindable(),
		onfilteropen,
		onfilterremove,
		onfiltersgone,
		note
	}: {
		/** Shows every tool; unset, only the way to cards and code. */
		full: boolean;
		rv: RowView;
		cm: ColumnModel;
		menus: TableMenus;
		/** Holds the host's layout buttons, which come first: the host lays the data out by them. */
		hostTools?: Snippet;
		searchOpen: boolean;
		/** Holds the search box while it shows, for the table's keys to go back into it. */
		searchInput?: HTMLInputElement;
		onopensearch: () => void;
		onclosesearch: () => void;
		/** Hands the keys back to the rows: the search closed, or sent the reader to its matches. */
		onleave: () => void;
		/** Tells whether rows and cards are offered. */
		hasModes: boolean;
		/** Counts the cards side by side at most; undefined: as many as fit. */
		cardsPerRow: number | undefined;
		/** Counts the cards a line holds as laid out, while no number is set. */
		fittedCards: number | undefined;
		onmode: (mode: TableMode) => void;
		/** Offers Tiles beside Table and Cards. */
		withTiles: boolean;
		/** Marks the … button on: selecting, or maximized, both turned on from its menu. */
		moreOn: boolean;
		/** Tells whether the table can show as written in the file, which the … menu then offers. */
		code: boolean;
		/** Draws the page controls, where they sit in the toolbar. */
		pager?: Snippet;
		/** Marks a comparison: its differences toggle and its own controls show. */
		pivot: boolean;
		comparisonMenu?: Snippet;
		/** Offers the switch between a tree and a flat list. */
		treeToggle: boolean;
		/** Names the column a tree's treemap sizes by; unset, there is no treemap to offer. */
		treeMeasure?: ColumnKey;
		treemapOn: boolean;
		onfilteropen: (e: MouseEvent, column: ColumnKey) => void;
		onfilterremove: (column: ColumnKey) => void;
		/** Takes the keyboard once the last filter's chip, which had it, is gone. */
		onfiltersgone: () => void;
		note?: ToolbarNote;
	} = $props();

	const s = settings();
	const fmtCount = countFormatter();
	const filters = $derived(rv.filters);
	/** Names the search box, for a screen reader too: a placeholder alone goes once typed in. */
	const searchLabel = $derived(
		t('table.searchPlaceholder', {
			count: cm.rows.length,
			n: fmtCount(cm.rows.length)
		})
	);
	const hiddenTitle = $derived(hiddenColumnsTitle(cm.hiddenLabels, fmtCount));
	/** Words the search's count beside its box: found so far and how far it got, stopped, or done. */
	const searchReadout = $derived.by(() => {
		const counts = {
			matched: fmtCount(rv.sorted.length),
			total: fmtCount(cm.rows.length)
		};
		const { progress, stopped } = rv.searched;
		const percent = (p: number) => Math.floor(p * 100) / 100;
		if (progress !== undefined)
			return t('table.searchingMatches', {
				...counts,
				percent: percent(progress)
			});
		if (stopped !== undefined)
			return t('table.searchStopped', {
				...counts,
				percent: percent(stopped)
			});
		return t('table.searchMatches', counts);
	});
</script>

{#snippet noteText()}
	{#if note?.text}<span
			class="toolbar-note"
			{@attach note.shown}
		>
			{note.text}
		</span>{/if}
{/snippet}

{#snippet moreButton(which: 'all' | 'code')}
	<!-- What the toolbar has no room for, a click away: picking items, code, the whole window. -->
	<button
		class={[`${ICON_BUTTON} tool more`, { on: which === 'all' && moreOn }]}
		aria-haspopup="menu"
		aria-expanded={!!menus.menu?.more}
		aria-label={t('table.more')}
		{@attach tooltip(() => t('table.more'))}
		onclick={(e) => (menus.menu = { ...below(e.currentTarget), more: which })}
	>
		<IconEllipsis aria-hidden="true" />
	</button>
{/snippet}

{#snippet columnsButton()}
	<button
		class={[`${ICON_BUTTON} tool`, { on: menus.panelOpen }]}
		aria-pressed={menus.panelOpen}
		onclick={() => menus.togglePanel()}
		aria-label={cm.hiddenCount
			? t('table.chooseColumnsWithHidden', {
					count: cm.hiddenCount,
					n: fmtCount(cm.hiddenCount)
				})
			: t('table.chooseColumns')}
		{@attach tooltip(() => hiddenTitle)}
	>
		<IconColumns aria-hidden="true" />
		{#if cm.hiddenCount}
			<span class="hidden-count">
				{fmtCount(cm.hiddenCount)}
			</span>
		{/if}
	</button>
{/snippet}

{#snippet modes()}
	<!-- Code is in the … menu: the switch keeps to the ways of showing the items. -->
	<TableModes
		mode={cm.cards ? 'cards' : 'table'}
		perRow={cardsPerRow}
		fitted={fittedCards}
		{withTiles}
		withCode={false}
		{onmode}
		onperrow={(n) => cm.setTableOption('cardsPerRow', n ?? null)}
	/>
{/snippet}

{#if full}
	<!-- contain: inline-size keeps the toolbar from widening the block; the table alone sets the width. -->
	<div
		class="au-table-toolbar toolbar"
		{@attach arrowsBetweenButtons}
	>
		<!-- First, so they stay put whatever else the toolbar holds: the host lays the data out by them. -->
		{#if hostTools}{@render hostTools()}{/if}
		{#if searchOpen}
			<div class="search-field search">
				<IconSearch aria-hidden="true" />
				<!-- svelte-ignore a11y_autofocus -->
				<input
					type="search"
					bind:this={searchInput}
					placeholder={searchLabel}
					aria-label={searchLabel}
					bind:value={rv.query}
					oninput={() => (rv.page = 0)}
					onkeydown={(e) => {
						if (composing(e)) return;
						if (e.key === 'Escape') {
							onclosesearch();
							onleave();
						} else if (e.key === 'Enter' || e.key === 'ArrowDown') {
							// Off to the matching rows, the search kept.
							e.preventDefault();
							rv.searchNow();
							onleave();
						}
					}}
					onblur={() => !rv.query && onclosesearch()}
					autofocus
					class="search-input"
				/>
				<button
					class="close-search reach"
					onmousedown={(e) => e.preventDefault()}
					onclick={onclosesearch}
					aria-label={t('find.close')}
				>
					<IconX aria-hidden="true" />
				</button>
			</div>
			<span
				class="matches readout"
				aria-live="polite"
				aria-busy={rv.searched.progress !== undefined}
			>
				{searchReadout}
			</span>
			{#if rv.hiddenMatches}
				<span class="matches readout">
					{t('table.searchHidden', {
						count: rv.hiddenMatches,
						n: fmtCount(rv.hiddenMatches)
					})}
				</span>
			{/if}
			<!-- What matches may be in one of them. -->
			{#if cm.hiddenCount}{@render columnsButton()}{/if}
			<!-- Whatever was found: said for some words alone, it would tell that a masked value holds them. -->
			{#if s.masks && rv.query.trim()}
				<span class="au-find-note matches readout">{t('find.masked')}</span>
			{/if}
			{#if rv.searched.progress !== undefined}
				<button
					class="{BUTTON} stop-search"
					onclick={() => rv.stopSearch()}
					{@attach tooltip(() => t('find.stopTitle'))}
				>
					{t('find.stop')}
				</button>
			{/if}
		{:else}
			<button
				class="{ICON_BUTTON} tool search-rows"
				onclick={onopensearch}
				aria-label={t('table.searchItems')}
				{@attach tooltip(() => t('table.searchItems'))}
			>
				<IconSearch aria-hidden="true" />
			</button>
			<!-- One column (a list of values) has nothing to choose between. -->
			{#if cm.available.length > 1}{@render columnsButton()}{/if}
			{#if menus.chartChoices.length}
				<button
					class="{ICON_BUTTON} tool chart-button"
					aria-haspopup="menu"
					aria-expanded={!!menus.menu?.charts}
					aria-label={t('common.chart')}
					{@attach tooltip(() => t('table.chartTitle'))}
					onclick={(e) =>
						(menus.menu = { ...below(e.currentTarget), charts: {} })}
				>
					<IconChartColumn aria-hidden="true" />
				</button>
			{/if}
			{#if menus.formulable}
				<button
					class={[
						`${ICON_BUTTON} tool formulas`,
						{ on: menus.formulas.showing }
					]}
					aria-pressed={menus.formulas.showing}
					aria-label={t('formula.toolbarButton')}
					{@attach tooltip(() => t('formula.toolbarTitle'))}
					onclick={(e) => menus.formulas.toggle(e.currentTarget)}
				>
					<IconSquareFunction aria-hidden="true" />
				</button>
			{/if}
			{#if hasModes}{@render modes()}{/if}
			{@render moreButton('all')}
		{/if}
		{@render pager?.()}
		{#if pivot}
			<button
				class="{BUTTON} differences"
				aria-pressed={rv.differencesOnly}
				disabled={rv.diffCount === 0 && !rv.differencesOnly}
				onclick={() => {
					rv.differencesOnly = !rv.differencesOnly;
					rv.page = 0;
				}}
			>
				{rv.diffToggleLabel}
			</button>
			{#if rv.wrongCount || rv.wrongOnly}
				<button
					class="{BUTTON} differences"
					aria-pressed={rv.wrongOnly}
					onclick={() => {
						rv.wrongOnly = !rv.wrongOnly;
						rv.page = 0;
					}}
				>
					{rv.wrongToggleLabel}
				</button>
			{/if}
			{@render comparisonMenu?.()}
		{/if}
		{#if treeToggle}
			<!-- A host with modes of its own (a folder's Tree and Flat) switches between them there. -->
			{#if !hostTools}
				<button
					class="{BUTTON} tree-mode"
					onclick={() => {
						rv.treeMode = !rv.treeMode;
						rv.page = 0;
					}}
					{@attach tooltip(() =>
						rv.treeMode ? t('table.flatTitle') : t('table.treeModeTitle')
					)}
				>
					{rv.treeMode ? t('common.flat') : t('table.tree')}
				</button>
			{/if}
			{#if rv.tree}
				<!-- The top level has no line to right-click: the whole tree opens and closes here. -->
				<button
					class="{ICON_BUTTON} tool"
					aria-label={t('common.expandAll')}
					{@attach tooltip(() => t('table.expandAllTitle'))}
					onclick={() => rv.setOpenAll(true)}
				>
					<IconChevronsUpDown aria-hidden="true" />
				</button>
				<button
					class="{ICON_BUTTON} tool"
					aria-label={t('common.collapseAll')}
					{@attach tooltip(() => t('table.collapseAllTitle'))}
					onclick={() => rv.setOpenAll(false)}
				>
					<IconChevronsDownUp aria-hidden="true" />
				</button>
				{#if treeMeasure}
					<button
						class={[`${ICON_BUTTON} tool`, { on: treemapOn }]}
						aria-pressed={treemapOn}
						aria-label={t('common.treemap')}
						{@attach tooltip(() =>
							t('table.treemapTitle', {
								column: cm.labelOf(treeMeasure)
							})
						)}
						onclick={() => (treemapOn = !treemapOn)}
					>
						<IconLayoutDashboard aria-hidden="true" />
					</button>
				{/if}
			{/if}
		{/if}
		<FilterChips
			filters={filters.shown}
			labelOf={cm.labelOf}
			describe={(c, f) => filters.describe(c, f)}
			onopen={onfilteropen}
			onremove={onfilterremove}
			onemptied={onfiltersgone}
			problems={menus.formulaProblems()}
		/>
		{@render noteText()}
	</div>
{:else}
	<!-- A small table at the top of a document keeps the way to cards and code, and only that. -->
	<div
		class="au-table-toolbar toolbar"
		{@attach arrowsBetweenButtons}
	>
		{#if hostTools}{@render hostTools()}{:else}{@render modes()}{/if}
		{#if code && !hostTools}{@render moreButton('code')}{/if}
		{@render noteText()}
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.toolbar {
			display: flex;
			min-height: 1.75rem;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			contain: inline-size;
			/* Room for each button's 44px target (controls.css), a wrapped row's too. */
			@media (pointer: coarse) {
				gap: 1.125rem 0.75rem;
			}
			/* On paper its buttons are gone: no height of its own, and the gap below it comes back
			   only with something printed in it (filter chips, the pager). */
			@media print {
				min-height: 0;
				margin-bottom: -0.5rem;
				& > :global(*) {
					margin-bottom: 0.5rem;
				}
			}
		}
		.search {
			max-width: 20rem;
			border-color: var(--color-accent-solid);
		}
		.search-input {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.close-search {
			--au-reach-x: -4px;
			padding-inline: 0.5rem;
			color: var(--color-muted);
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink-soft);
				}
			}
			& > :global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		.matches {
			flex-shrink: 0;
		}
		.search-rows > :global(svg) {
			color: var(--color-muted);
		}
		.hidden-count {
			margin-left: 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-variant-numeric: tabular-nums;
		}
		.differences,
		.tree-mode {
			flex-shrink: 0;
		}
		.differences[aria-pressed='true'] {
			border-color: var(--color-changed-line);
			background-color: var(--color-changed-soft);
			color: var(--color-changed-ink);
		}
	}
</style>
