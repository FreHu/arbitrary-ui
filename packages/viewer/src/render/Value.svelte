<script
	lang="ts"
	module
>
	// Loads views only some documents need when one first shows (lazy.ts).
	import { lazy } from './lazy';
	const DiffView = lazy(() => import('./DiffView.svelte'));
	const TextDiff = lazy(() => import('./TextDiff.svelte'));
	const Heatmap = lazy(() => import('./charts/Heatmap.svelte'));
	const GraphView = lazy(() => import('./diagram/GraphView.svelte'));
	const TilesView = lazy(() => import('./TilesView.svelte'));
</script>

<script lang="ts">
	import { tooltip } from './tooltip';
	import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
	import { refOf } from '@arbitrary-ui/core/infer/schema/refs';
	import {
		shapeFor,
		withNotes,
		type ColumnKey,
		type RowKey
	} from '@arbitrary-ui/core/infer/shape';
	import { placeOfCell, type Unnested } from '@arbitrary-ui/core/infer/unnest';
	import SplitLine from './table/SplitLine.svelte';
	import {
		formatMoneyObject,
		formatValue,
		isChipListKey,
		toneOf
	} from '@arbitrary-ui/core/infer/values';
	import { moneyOf } from '@arbitrary-ui/core/infer/values/money';
	import { isSeries } from '@arbitrary-ui/core/infer/shape';
	import Sparkline from './charts/Sparkline.svelte';
	import RenderFailed from './RenderFailed.svelte';
	import PivotView from './PivotView.svelte';
	import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
	import { shapeView, viewsOf } from '@arbitrary-ui/core/infer/views';
	import { viewComponentFor } from '../plugins';
	import { axisTable } from '@arbitrary-ui/core/infer/shapes/axes';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import Chip from './Chip.svelte';
	import EmptyValue from './EmptyValue.svelte';
	import RefLink from './RefLink.svelte';
	import ShowMore from './ShowMore.svelte';
	import {
		gridNumberFormat,
		optionsAt,
		keyNoteAt,
		rootOptionsOf,
		settings
	} from './context';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import ListView from './ListView.svelte';
	import ObjectView from './ObjectView.svelte';
	import Primitive from './Primitive.svelte';
	import { pathKey } from './schema-index';
	import SourceCode from './SourceCode.svelte';
	import TableView from './table/TableView.svelte';
	import Value from './Value.svelte';

	let {
		value,
		key,
		parent,
		path = [],
		fieldOptions: given,
		depth = 0,
		indexes = false,
		from
	}: {
		value: unknown;
		key?: string;
		parent?: unknown;
		path?: Path;
		/** Holds the option, already resolved by the parent; resolved here when absent. */
		fieldOptions?: FieldOptions;
		depth?: number;
		/** Shows, for a list, each item's position beside it. */
		indexes?: boolean;
		/** Holds where the rows of a list gathered from many places came from: its cells point there. */
		from?: Unnested;
	} = $props();

	const s = settings();
	const fromOptions = $derived(
		given ?? (path.length === 0 ? rootOptionsOf(s) : optionsAt(s, path))
	);
	/** Holds the reader's switch to code or back, over what the options say. */
	const chosen = $derived(s.codeViews?.get(pathKey(path))?.code);
	/** Holds the lists the reader split it along, over the `unnest` option: none takes the option off. */
	const chosenSplit = $derived(s.splits?.get(pathKey(path))?.lists);
	const fieldOptions = $derived.by(() => {
		const viewed =
			chosen === undefined || chosen === (fromOptions?.view === 'code')
				? fromOptions
				: {
						...fromOptions,
						view: chosen ? ('code' as const) : ('table' as const)
					};
		if (chosenSplit === undefined) return viewed;
		return {
			...viewed,
			unnest: chosenSplit.length ? [...chosenSplit] : undefined
		};
	});
	/** Splits it along these lists, or with none puts it back as it was. */
	const splitAlong = (lists: string[]) =>
		s.splits?.set(pathKey(path), { path, lists });
	const showAsCode = (code: boolean, cards?: boolean) =>
		s.codeViews?.set(pathKey(path), {
			path,
			code,
			cards
		});
	/** Holds the mode picked above the code, for the table to open in once. */
	const startCards = $derived(s.codeViews?.get(pathKey(path))?.cards);
	const views = $derived(
		viewsOf(value, {
			key,
			parent,
			fieldOptions,
			at: path,
			titleAt: (list) => optionsAt(s, list)?.title
		})
	);
	/** Holds the rows a split made, with where each came from; drawn in place of the value. */
	const split = $derived(shapeView(views).split);
	const data = $derived(split?.rows ?? value);
	/** Finds where a cell of rows gathered from many places sits: the split's, or the caller's. */
	const placeOf = $derived.by(() => {
		const source = split ?? from;
		return (
			source
			&& ((row: RowKey, c: ColumnKey) =>
				typeof row === 'number' ? placeOfCell(source, row, c) : undefined)
		);
	});
	/** Names the table's own rows in the line above a split: its key, or the top of the file. */
	const splitTop = $derived(
		typeof path.at(-1) === 'string'
			? String(path.at(-1))
			: t('structure.topLevel')
	);
	/** Picks the view drawn: the first the viewer has a component for. */
	const shown = $derived(
		views.find((v) => v.kind !== 'plugin' || viewComponentFor(v.view.name))
			?? shapeView(views)
	);
	const axes = $derived(shapeView(views).axes);
	const shape = $derived.by(() => {
		const found = shapeView(views).shape;
		// A comparison's keys explained: YAML comments or a schema's descriptions, in any column.
		return found.kind === 'table' && found.pivot
			? withNotes(found, keyNoteAt(s, path))
			: found;
	});
	/** Collapsed sections render nothing, so a graph's rows cost nothing until asked for. */
	let graphData = $state(false);

	/** Beyond this, structure is hidden behind a click so pathological nesting can't hang the page. */
	const MAX_DEPTH = 32;
	let revealed = $state(false);
	const NUMBERS_ON_A_LINE = 20;
	/** Shows numbers and tuples a thousand at a time: they are cheap, but a page of them isn't. */
	const NUMBERS_STEP = 1000;
	let numbersShown = $state(NUMBERS_STEP);
</script>

<!-- A value that throws while it renders costs its own place, not the page: shown as it is in the data. -->
<svelte:boundary onerror={(e) => console.error('Showing a value failed:', e)}>
	{@render content()}
	{#snippet failed()}
		<RenderFailed {value} />
	{/snippet}
</svelte:boundary>

{#snippet content()}
	{#if shown.kind === 'plugin'}
		{@const Plugged = viewComponentFor(shown.view.name)!}
		{@const model = shown.model}
		{#if shown.data === 'below'}
			<div class="stack">
				{@render view()}
				{@render body()}
			</div>
		{:else}
			{@render view()}
		{/if}
		{#snippet view()}
			<Plugged
				{model}
				{value}
				{key}
				{parent}
				{path}
				{fieldOptions}
				{depth}
			/>
		{/snippet}
	{:else if shown.kind === 'graph'}
		<!-- The network drawn from its rows; the rows themselves a click away. -->
		<div class="stack">
			<GraphView graph={shown.graph} />
			<details
				class="au-graph-data"
				bind:open={graphData}
			>
				<summary class="data-toggle">
					{t('value.nodesAndLinks')}
				</summary>
				{#if graphData}
					<div class="data">{@render body()}</div>
				{/if}
			</details>
		</div>
	{:else if shown.kind === 'diff'}
		<DiffView
			lists={shown.lists}
			{path}
			{fieldOptions}
			{depth}
		/>
	{:else if shown.kind === 'textDiff'}
		<TextDiff
			before={shown.before}
			after={shown.after}
			language={shown.language}
		/>
	{:else if shown.kind === 'heatmap'}
		<!-- The grid drawn against its labeled axes, the numbers themselves below. -->
		<div class="stack">
			<Heatmap
				grid={value as number[][]}
				axes={shown.axes}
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
			{fieldOptions}
			depth={0}
		/>
	{:else if shape.kind === 'primitive'}
		<Primitive
			{value}
			{key}
			{parent}
			{path}
			{fieldOptions}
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
		{@const list = data as unknown[]}
		{#if isSeries(list)}
			<Sparkline
				values={list}
				last={false}
				format={(n) => formatValue(key, n, parent, s.format, fieldOptions).text}
			/>
		{/if}
		<!-- A few stay on one line; a long list wraps between numbers, a thousand at a time. -->
		<span
			class={[
				'au-numbers',
				'numbers',
				list.length <= NUMBERS_ON_A_LINE && 'one-line'
			]}
		>
			[ {list.slice(0, numbersShown).map(String).join(', ')}{list.length
			> numbersShown
				? ', …'
				: ''} ]
		</span>
		{@render showMoreNumbers(list.length)}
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
		{@const list = data as unknown[][]}
		<div class="au-tuples tuples">
			{#each list.slice(0, numbersShown) as t, i (i)}
				<span class="one-line">[{t.map(String).join(', ')}]</span>
			{/each}
		</div>
		{@render showMoreNumbers(list.length)}
	{:else if shape.kind === 'chips'}
		<div class="au-chips chips">
			{#each data as unknown[] as item, i (i)}
				{@const text = String(item)}
				<Chip
					{text}
					tone={fieldOptions?.tones?.[text]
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
			columnOverrides={{ [axes.rows.key]: { pinned: 'start' } }}
			{path}
			{fieldOptions}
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
					{fieldOptions}
					{depth}
				/>
			{:else}
				{#if split && fieldOptions?.unnest}
					<SplitLine
						top={splitTop}
						lists={fieldOptions.unnest}
						onback={(kept) => splitAlong(fieldOptions.unnest!.slice(0, kept))}
					/>
				{/if}
				<TableView
					columns={shape.columns}
					rows={shape.rows}
					pivot={shape.pivot}
					segments={shape.segments}
					labels={shape.labels}
					{path}
					{fieldOptions}
					{depth}
					oncode={s.codeViews && !shape.pivot
						? () => showAsCode(true)
						: undefined}
					{startCards}
					onstarted={() => showAsCode(false)}
					{placeOf}
					onsplit={s.splits && !from && !shape.pivot
						? (c) => splitAlong([...(fieldOptions?.unnest ?? []), c])
						: undefined}
				/>
			{/if}
		{/key}
	{:else if shape.kind === 'tiles'}
		<TilesView
			items={data as Record<string, unknown>[]}
			{path}
			{fieldOptions}
		/>
	{:else if shape.kind === 'list'}
		<ListView
			items={data as unknown[]}
			{key}
			{path}
			{depth}
			{indexes}
		/>
	{:else}
		<ObjectView
			value={data as Record<string, unknown>}
			{path}
			{depth}
		/>
	{/if}
{/snippet}

{#snippet showMoreNumbers(length: number)}
	{#if length > numbersShown}
		<ShowMore
			left={length - numbersShown}
			step={NUMBERS_STEP}
			onmore={() => (numbersShown += NUMBERS_STEP)}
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
		/* A line of text, not a box: the chips sit on the line the text beside them does. */
		.chips > :global(:not(:last-child)) {
			margin-inline-end: 0.25rem;
		}
	}
</style>
