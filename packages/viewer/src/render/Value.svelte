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
	import { tooltip } from './tooltip.svelte.ts';
	import {
		type FieldOptions,
		type Path,
		optionsAt
	} from '@arbitrary-ui/core/infer/aui';
	import { refOf } from '@arbitrary-ui/core/infer/schema/refs';
	import {
		shapeFor,
		withNotes,
		type ColumnKey,
		type RowKey
	} from '@arbitrary-ui/core/infer/shape';
	import {
		placeOfCell,
		type Unnested,
		splitLeftOut
	} from '@arbitrary-ui/core/infer/unnest';
	import {
		placeInPivot,
		type GatheredItems,
		type PlaceOf
	} from './table/cells';
	import SplitLine from './table/SplitLine.svelte';
	import {
		formatValue,
		isChipListKey,
		toneOf
	} from '@arbitrary-ui/core/infer/values';
	import { isSeries } from '@arbitrary-ui/core/infer/shape';
	import Sparkline from './charts/Sparkline.svelte';
	import RenderFailed from './RenderFailed.svelte';
	import PivotView from './PivotView.svelte';
	import LeftOutNotes from './table/LeftOutNotes.svelte';
	import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
	import { shapeView, viewsOf } from '@arbitrary-ui/core/infer/views';
	import { viewComponentFor } from '../plugins';
	import { axisTable } from '@arbitrary-ui/core/infer/shapes/axes';
	import type { Axis } from '@arbitrary-ui/core/infer/shapes/axes';
	import { fieldLabel, nearestLabel } from './field-label';
	import Chip from './Chip.svelte';
	import EmptyValue from './EmptyValue.svelte';
	import RefLink from './RefLink.svelte';
	import ShowMore from './ShowMore.svelte';
	import {
		gridNumberFormat,
		keyNoteAt,
		revealBelow,
		settings
	} from './context';
	import { choiceBase } from '../document/view-choices.svelte';
	import { hasPicture } from './tile-image';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import ListView from './ListView.svelte';
	import NumberLists from './NumberLists.svelte';
	import ObjectView from './ObjectView.svelte';
	import Primitive from './Primitive.svelte';
	import SpriteIcon from './SpriteIcon.svelte';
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
		from,
		items,
		alone = false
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
		/** Says what the rows it holds take from the table they are of (a group's items). */
		items?: GatheredItems;
		/** Says nothing around it has its value changed in place: a list of numbers does it itself. */
		alone?: boolean;
	} = $props();

	const s = settings();
	/** Holds the options, the reader's choices among them (Show as code, Split into rows). */
	const fieldOptions = $derived(given ?? optionsAt(s, path));
	/** Splits it along these lists, or with none puts it back as it was. */
	const splitAlong = (lists: string[]) =>
		s.choices?.set(path, 'unnest', lists.length ? [...lists] : null);
	/**
	 * Shows it as code, on its own path alone, or back as it was before (a graph, opened or the file's), its
	 * table in the mode picked above the code.
	 */
	function showAsCode(code: boolean, cards?: boolean) {
		const key = pathKey(path);
		if (cards === undefined) s.codeCards?.delete(key);
		else s.codeCards?.set(key, cards);
		if (code) s.choices?.cover(path, 'view', 'code', { exact: true });
		else s.choices?.putBack(path, 'view', choiceBase(s), { exact: true });
	}
	/** Holds the mode picked above the code or the tiles, for the table to open in once. */
	const startCards = $derived(s.codeCards?.get(pathKey(path)));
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
	/** Holds the items as tiles take them: a list of objects as it is in the data, not gathered or split. */
	const tileItems = $derived(
		s.choices
			&& !s.tableTools
			&& !from
			&& !split
			&& Array.isArray(value)
			&& value.every(isPlainObject)
			? value
			: undefined
	);
	/** Tells whether the table offers tiles: its items hold a picture, or the file shows them as tiles. */
	const offersTiles = $derived(
		!!tileItems
			&& (optionsAt(choiceBase(s), path)?.view === 'tiles'
				|| hasPicture(tileItems, !!s.localFile))
	);
	const showTiles = () => s.choices?.cover(path, 'view', 'tiles');
	/** Shows tiles as the table they were before, or the one the items make, in rows or as cards. */
	function tilesToTable(cards: boolean) {
		s.codeCards?.set(pathKey(path), cards);
		const { choices } = s;
		choices?.putBack(path, 'view', choiceBase(s));
		// Items that make no table by themselves (one alone, or none like another) are asked to.
		if (
			!choices?.chosen(path, 'view')
			&& shapeFor(value, key, undefined).kind !== 'table'
		)
			choices?.set(path, 'view', 'table');
	}
	/** Finds where a cell of rows gathered from many places sits: a pivot side's, the split's, or the caller's. */
	const placeOf = $derived.by((): PlaceOf | undefined => {
		if (shape.kind === 'table' && shape.pivot)
			return placeInPivot(shape.places, path);
		const source = split ?? from;
		if (!source) return items?.placeOf;
		return (row: RowKey, c: ColumnKey) =>
			typeof row === 'number' ? placeOfCell(source, row, c) : undefined;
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
	/** Names a grid's axis, a field beside the grid. */
	const axisLabel = (axis: Axis) =>
		fieldLabel(s, [...path.slice(0, -1), axis.key], parent);
	/** Collapsed sections render nothing, so a graph's rows cost nothing until asked for. */
	let graphData = $state(false);

	/** Beyond this, structure is hidden behind a click so pathological nesting can't hang the page. */
	const MAX_DEPTH = 32;
	let revealed = $state(false);
	// A path to reveal at or below a value hidden this deep: show it.
	$effect(() => {
		if (depth >= MAX_DEPTH && revealBelow(s.reveal, path)) revealed = true;
	});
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
		{const Plugged = $derived(viewComponentFor(shown.view.name)!)}
		{const model = $derived(shown.model)}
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
			<GraphView
				graph={shown.graph}
				groupLabel={shown.graph.groupBy
					&& fieldLabel(s, [...path, ...shown.graph.groupBy], undefined)}
			/>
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
				title={fieldLabel(s, path, parent)}
				labels={{
					rows: axisLabel(shown.axes.rows),
					columns: axisLabel(shown.axes.columns)
				}}
			/>
			{@render body()}
		</div>
	{:else}
		{@render body()}
	{/if}
{/snippet}

{#snippet body()}
	{#if depth >= MAX_DEPTH && !revealed && shape.kind !== 'primitive'}
		<!-- Opens in place, as a cell's [ count ] does; once open, the value takes the button's place. -->
		<button
			class="deep"
			aria-expanded={false}
			onclick={() => (revealed = true)}
		>
			<SpriteIcon
				name="chevron-right"
				class="line-icon"
			/>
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
				{@attach tooltip(() => t('value.positionalTitle'))}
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
			ontable={s.choices && shapeFor(value, key, 'table').kind === 'table'
				? (cards) => showAsCode(false, cards)
				: undefined}
		/>
	{:else if shape.kind === 'empty'}
		<EmptyValue list={shape.of === 'array'} />
	{:else if shape.kind === 'numbers'}
		{const list = $derived(data as unknown[])}
		{#if fieldOptions?.view === 'sparkline' && isSeries(list)}
			<Sparkline
				values={list}
				last={false}
				format={(n) => formatValue(key, n, parent, s.format, fieldOptions).text}
			/>
		{/if}
		{#if alone && s.edit}
			<NumberLists
				lists={[
					{
						path,
						value: list,
						label: (key && nearestLabel(s, path)) || t('table.numberList')
					}
				]}
				shown={numberLine}
			/>
		{:else}
			{@render numberLine(list)}
		{/if}
		{@render showMoreNumbers(list.length)}
	{:else if shape.kind === 'money'}
		<span class="au-money money">
			{formatValue(key, value, parent, s.format, fieldOptions).text}
		</span>
	{:else if shape.kind === 'ref'}
		<RefLink
			ref={refOf(value)!}
			{path}
			{depth}
		/>
	{:else if shape.kind === 'tuples'}
		{const list = $derived(data as unknown[][])}
		<div class="au-tuples tuples">
			{#if s.edit}
				<NumberLists
					lists={list.slice(0, numbersShown).map((value, i) => ({
						path: [...path, i],
						value,
						label: t('value.listItem', { n: String(i + 1) })
					}))}
					shown={tuple}
				/>
			{:else}
				{#each list.slice(0, numbersShown) as t, i (i)}
					{@render tuple(t)}
				{/each}
			{/if}
		</div>
		{@render showMoreNumbers(list.length)}
	{:else if shape.kind === 'chips'}
		<div class="au-chips chips">
			{#each data as unknown[] as item, i (i)}
				{const text = $derived(String(item))}
				<Chip
					{text}
					tone={fieldOptions?.tones?.[text]
						?? (isChipListKey(key) ? toneOf(text) : 'neutral')}
				/>
			{/each}
		</div>
	{:else if shape.kind === 'table' && axes && !shape.pivot}
		{const t = $derived(
			axisTable(value as number[][], axes, (n) =>
				gridNumberFormat(s.format.locale).format(n)
			)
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
				{#if shape.pivot && !path.length}<LeftOutNotes />{/if}
				{#if split && fieldOptions?.unnest}
					<SplitLine
						top={splitTop}
						lists={fieldOptions.unnest}
						leftOut={splitLeftOut(value, fieldOptions.unnest)}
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
					oncode={s.choices && !shape.pivot
						? () => showAsCode(true)
						: undefined}
					ontiles={offersTiles && !shape.pivot ? showTiles : undefined}
					{startCards}
					onstarted={() => s.codeCards?.delete(pathKey(path))}
					{placeOf}
					columnOverrides={items?.options}
					onsplit={s.choices && !from && !shape.pivot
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
			ontable={tileItems && s.dataTools !== false ? tilesToTable : undefined}
		/>
	{:else if shape.kind === 'list'}
		<ListView
			items={data as unknown[]}
			{key}
			{path}
			{depth}
			{indexes}
			gathered={items}
		/>
	{:else}
		<ObjectView
			value={data as Record<string, unknown>}
			{path}
			{depth}
			options={items?.options}
		/>
	{/if}
{/snippet}

<!-- A few stay on one line; a long list wraps between numbers, a thousand at a time. -->
{#snippet numberLine(list: unknown[])}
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
{/snippet}

{#snippet tuple(numbers: unknown[])}
	<span class="au-numbers one-line">[{numbers.map(String).join(', ')}]</span>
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
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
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
