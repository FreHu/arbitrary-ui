<script lang="ts">
	import { tooltip } from './tooltip';
	import type { Hint, Path } from '@arbitrary-ui/core/infer/hints';
	import { refOf } from '@arbitrary-ui/core/infer/refs';
	import { shapeFor, withNotes } from '@arbitrary-ui/core/infer/shape';
	import {
		formatMoneyObject,
		formatValue,
		isChipListKey,
		toneOf
	} from '@arbitrary-ui/core/infer/values';
	import { moneyOf } from '@arbitrary-ui/core/infer/money';
	import { isSeries } from '@arbitrary-ui/core/infer/shape';
	import Sparkline from './Sparkline.svelte';
	import { rowLists } from '@arbitrary-ui/core/infer/diff';
	import DiffView from './DiffView.svelte';
	import RenderFailed from './RenderFailed.svelte';
	import PivotView from './PivotView.svelte';
	import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
	import { structureViewOf } from '@arbitrary-ui/core/plugins';
	import { viewComponentFor } from '../plugins';
	import { axisTable, gridAxes } from '@arbitrary-ui/core/infer/axes';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { graphOf } from '@arbitrary-ui/core/infer/graph';
	import GraphView from './GraphView.svelte';
	import Heatmap from './Heatmap.svelte';
	import Chip from './Chip.svelte';
	import EmptyValue from './EmptyValue.svelte';
	import RefLink from './RefLink.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { gridNumberFormat, hintAt, rootHintOf, settings } from './context';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import ListView from './ListView.svelte';
	import TilesView from './TilesView.svelte';
	import ObjectView from './ObjectView.svelte';
	import Primitive from './Primitive.svelte';
	import { pathKey } from './schema-index';
	import SourceCode from './SourceCode.svelte';
	import TableView from './TableView.svelte';
	import Value from './Value.svelte';

	let {
		value,
		key,
		parent,
		path = [],
		hint: given,
		depth = 0,
		indexes = false
	}: {
		value: unknown;
		key?: string;
		parent?: unknown;
		path?: Path;
		/** Holds the hint, already resolved by the parent; resolved here when absent. */
		hint?: Hint;
		depth?: number;
		/** Shows, for a list, each item's position beside it. */
		indexes?: boolean;
	} = $props();

	const s = settings();
	const hinted = $derived(
		given ?? (path.length === 0 ? rootHintOf(s) : hintAt(s, path))
	);
	/** Holds the reader's switch to code or back, over what the hints say. */
	const chosen = $derived(s.codeViews?.get(pathKey(path))?.code);
	const hint = $derived(
		chosen === undefined || chosen === (hinted?.view === 'code')
			? hinted
			: { ...hinted, view: chosen ? 'code' : 'table' }
	);
	const showAsCode = (code: boolean, cards?: boolean) =>
		s.codeViews?.set(pathKey(path), {
			path,
			code,
			cards
		});
	/** Holds the mode picked above the code, for the table to open in once. */
	const startCards = $derived(s.codeViews?.get(pathKey(path))?.cards);
	const shape = $derived.by(() => {
		const found = shapeFor(value, key, hint?.view);
		// A comparison's keys explained: YAML comments or a schema's descriptions, in any column.
		return found.kind === 'table' && found.pivot
			? withNotes(
					found,
					(c, segments) => hintAt(s, [...path, c, ...segments])?.description
				)
			: found;
	});
	/** Tells whether it's drawn from the data itself; a view hint asks for something else. */
	const asIs = $derived(!hint?.view || hint.view === 'auto');
	/** Finds a plugin's view of it, and the component that draws it. */
	const plugged = $derived.by(() => {
		if (hint?.view === 'code') return undefined;
		const found = structureViewOf(value, {
			key,
			parent,
			hint
		});
		const component = found && viewComponentFor(found.view.name);
		return component && { ...found, component };
	});
	const axes = $derived(asIs ? gridAxes(value, key, parent) : undefined);
	const graph = $derived(asIs ? graphOf(value) : undefined);
	/** Finds two lists of rows to compare, row by row, when the hints ask for a diff. */
	const diffOf = $derived(hint?.view === 'diff' ? rowLists(value) : undefined);
	/** Collapsed sections render nothing, so a graph's rows cost nothing until asked for. */
	let graphData = $state(false);
	/** Past this many cells a heatmap costs more to draw than it shows. */
	const HEATMAP_MAX_CELLS = 20_000;
	const heatmap = $derived(
		axes
			&& axes.rows.values.length * axes.columns.values.length
				<= HEATMAP_MAX_CELLS
	);

	/** Beyond this, structure is hidden behind a click so pathological nesting can't hang the page. */
	const MAX_DEPTH = 32;
	let revealed = $state(false);
	const NUMBERS_ON_A_LINE = 20;
	const NUMBERS_SHOWN = 1000;
</script>

<!-- A value that throws while it renders costs its own place, not the page: shown as it is in the data. -->
<svelte:boundary onerror={(e) => console.error('Showing a value failed:', e)}>
	{@render content()}
	{#snippet failed(error)}
		<RenderFailed
			{value}
			{error}
		/>
	{/snippet}
</svelte:boundary>

{#snippet content()}
	{#if plugged}
		{@const Plugged = plugged.component}
		{#if plugged.view.placement === 'above'}
			<div class="stack">
				{@render view()}
				{@render body()}
			</div>
		{:else}
			{@render view()}
		{/if}
		{#snippet view()}
			<Plugged
				model={plugged.model}
				{value}
				{key}
				{parent}
				{path}
				{hint}
				{depth}
			/>
		{/snippet}
	{:else if graph}
		<!-- The network drawn from its rows; the rows themselves a click away. -->
		<div class="stack">
			<GraphView {graph} />
			<details
				class="au-graph-data"
				bind:open={graphData}
			>
				<summary class="data-toggle">
					{t('value.nodesAndEdges')}
				</summary>
				{#if graphData}
					<div class="data">{@render body()}</div>
				{/if}
			</details>
		</div>
	{:else if diffOf}
		<DiffView
			lists={diffOf}
			{path}
			{hint}
			{depth}
		/>
	{:else if heatmap && axes}
		<!-- The grid drawn against its labelled axes, the numbers themselves below. -->
		<div class="stack">
			<Heatmap
				grid={value as number[][]}
				{axes}
				title={keyLabel(key ?? '', s.format)}
			/>
			{@render body()}
		</div>
	{:else}
		{@render body()}
	{/if}
{/snippet}

{#snippet body()}
	{#if depth >= MAX_DEPTH && !revealed && shape.kind !== 'primitive'}
		<button
			class="deep"
			onclick={() => (revealed = true)}
		>
			{t('value.nestedDeep', { depth: String(MAX_DEPTH) })}
		</button>
	{:else if revealed}
		<Value
			{value}
			{key}
			{parent}
			{path}
			{hint}
			depth={0}
		/>
	{:else if shape.kind === 'primitive'}
		<Primitive
			{value}
			{key}
			{parent}
			{path}
			{hint}
			{depth}
		/>
	{:else if shape.kind === 'json'}
		{#if shape.positional}
			<div
				class="positional"
				use:tooltip={t('value.positionalTitle')}
			>
				{t('value.positional')}
			</div>
		{/if}
		<SourceCode
			{value}
			{path}
		/>
	{:else if shape.kind === 'code'}
		<SourceCode
			{value}
			{path}
			asWritten
			ontable={s.codeViews && shapeFor(value, key, 'table').kind === 'table'
				? (cards) => showAsCode(false, cards)
				: undefined}
		/>
	{:else if shape.kind === 'empty'}
		<EmptyValue list={shape.of === 'array'} />
	{:else if shape.kind === 'numbers'}
		{@const list = value as unknown[]}
		{#if isSeries(list)}
			<Sparkline
				values={list}
				last={false}
				format={(n) => formatValue(key, n, parent, s.format, hint).text}
			/>
		{/if}
		<!-- A few stay on one line; a long list wraps between numbers, the first thousand shown. -->
		<span
			class={[
				'au-numbers',
				'numbers',
				list.length <= NUMBERS_ON_A_LINE && 'one-line'
			]}
		>
			[ {list.slice(0, NUMBERS_SHOWN).map(String).join(', ')}{list.length
			> NUMBERS_SHOWN
				? `, ${t('value.moreItems', {
						n: formatCount(list.length - NUMBERS_SHOWN, s.format.locale)
					})}`
				: ''} ]
		</span>
	{:else if shape.kind === 'money'}
		<span class="au-money money">
			{formatMoneyObject(moneyOf(value)!, s.format)}
		</span>
	{:else if shape.kind === 'ref'}
		<RefLink
			ref={refOf(value)!}
			{path}
			{depth}
		/>
	{:else if shape.kind === 'tuples'}
		{@const list = value as unknown[][]}
		<div class="au-tuples tuples">
			{#each list.slice(0, NUMBERS_SHOWN) as t, i (i)}
				<span class="one-line">[{t.map(String).join(', ')}]</span>
			{/each}
			{#if list.length > NUMBERS_SHOWN}
				<span class="more">
					{t('value.moreItems', {
						n: formatCount(list.length - NUMBERS_SHOWN, s.format.locale)
					})}
				</span>
			{/if}
		</div>
	{:else if shape.kind === 'chips'}
		<div class="au-chips chips">
			{#each value as unknown[] as item, i (i)}
				{@const text = String(item)}
				<Chip
					{text}
					tone={hint?.tones?.[text]
						?? (isChipListKey(key) ? toneOf(text) : 'neutral')}
				/>
			{/each}
		</div>
	{:else if shape.kind === 'table' && axes && !shape.pivot}
		{@const t = axisTable(value as number[][], axes, (n) =>
			gridNumberFormat(s.format.locale).format(n)
		)}
		<TableView
			columns={t.columns}
			rows={t.rows}
			labels={t.labels}
			columnOverrides={{ [axes.rows.key]: { pinned: 'left' } }}
			{path}
			{hint}
			{depth}
		/>
	{:else if shape.kind === 'table'}
		<!-- Keyed so switching between a plain table and a pivot doesn't carry filters across. -->
		{#key shape.pivot}
			{#if shape.pivot === 'differs' && isPlainObject(value)}
				<PivotView
					{value}
					{shape}
					{path}
					{hint}
					{depth}
				/>
			{:else}
				<TableView
					columns={shape.columns}
					rows={shape.rows}
					pivot={shape.pivot}
					segments={shape.segments}
					labels={shape.labels}
					{path}
					{hint}
					{depth}
					oncode={s.codeViews && !shape.pivot
						? () => showAsCode(true)
						: undefined}
					{startCards}
					onstarted={() => showAsCode(false)}
				/>
			{/if}
		{/key}
	{:else if shape.kind === 'tiles'}
		<TilesView
			items={value as Record<string, unknown>[]}
			{path}
			{hint}
		/>
	{:else if shape.kind === 'list'}
		<ListView
			items={value as unknown[]}
			{key}
			{path}
			{depth}
			{indexes}
		/>
	{:else}
		<ObjectView
			value={value as Record<string, unknown>}
			{path}
			{depth}
		/>
	{/if}
{/snippet}

<style>
	@layer reset, base, components;
	@layer components {
		.stack {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 0.75rem;
		}
		.data-toggle {
			cursor: pointer;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			user-select: none;
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink-soft);
				}
			}
		}
		.data {
			margin-top: 0.5rem;
		}
		.deep {
			padding: 0.125rem 0.375rem;
			border-radius: var(--radius-sm);
			background-color: var(--color-tint);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-ink-soft);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-line);
				}
			}
		}
		.positional {
			margin-bottom: 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.numbers,
		.tuples {
			font-family: var(--font-mono);
			font-size: 0.92em;
			font-variant-numeric: tabular-nums;
		}
		.one-line {
			white-space: nowrap;
		}
		.money {
			white-space: nowrap;
			font-variant-numeric: tabular-nums;
		}
		.tuples {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem 0.75rem;
		}
		.more {
			color: var(--color-muted);
		}
		/* A line of text, not a box: the chips sit on the line the text beside them does. */
		.chips > :global(:not(:last-child)) {
			margin-inline-end: 0.25rem;
		}
	}
</style>
