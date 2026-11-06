<script lang="ts">
	import type { Hint, Path } from '@arbitrary-ui/core/infer/hints';
	import { compactJson } from '@arbitrary-ui/core/infer/json';
	import { refOf } from '@arbitrary-ui/core/infer/refs';
	import { shapeFor, withNotes } from '@arbitrary-ui/core/infer/shape';
	import {
		formatMoneyObject,
		formatValue,
		isChipListKey,
		moneyOf,
		toneOf
	} from '@arbitrary-ui/core/infer/values';
	import { isSeries } from '@arbitrary-ui/core/infer/shape';
	import Sparkline from './Sparkline.svelte';
	import { rowLists } from '@arbitrary-ui/core/infer/diff';
	import DiffView from './DiffView.svelte';
	import {
		notesOf,
		peaksOf,
		soundColumn
	} from '@arbitrary-ui/core/infer/audio';
	import Playlist from './Playlist.svelte';
	import { axisTable, gridAxes } from '@arbitrary-ui/core/infer/axes';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import { graphOf } from '@arbitrary-ui/core/infer/graph';
	import GraphView from './GraphView.svelte';
	import Heatmap from './Heatmap.svelte';
	import { clock } from './audio';
	import Chip from './Chip.svelte';
	import EmptyValue from './EmptyValue.svelte';
	import PianoRoll from './PianoRoll.svelte';
	import RefLink from './RefLink.svelte';
	import Waveform from './Waveform.svelte';
	import { hintAt, rootHintOf, settings } from './context';
	import { spokenLength, t } from '@arbitrary-ui/core/i18n/language.svelte';
	import ListView from './ListView.svelte';
	import ObjectView from './ObjectView.svelte';
	import Primitive from './Primitive.svelte';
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
		/** Already resolved by the parent; resolved here when absent. */
		hint?: Hint;
		depth?: number;
		/** For a list: each item's position beside it. */
		indexes?: boolean;
	} = $props();

	const s = settings();
	const hint = $derived(
		given ?? (path.length === 0 ? rootHintOf(s) : hintAt(s, path))
	);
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
	/** Sound drawn from the data itself; a view hint asks for something else. */
	const asIs = $derived(!hint?.view || hint.view === 'auto');
	const peaks = $derived(asIs ? peaksOf(value, key) : undefined);
	const notes = $derived(asIs ? notesOf(value) : undefined);
	const axes = $derived(asIs ? gridAxes(value, key, parent) : undefined);
	const graph = $derived(asIs ? graphOf(value) : undefined);
	/** Two lists of rows to compare, row by row, when the hints ask for a diff. */
	const diffOf = $derived(hint?.view === 'diff' ? rowLists(value) : undefined);
	/** The key each row's sound is under, when the hints ask for a playlist. */
	const soundKey = $derived(
		hint?.view === 'playlist' ? soundColumn(value) : undefined
	);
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

{#if notes}
	<!-- The notes drawn and playable, the data itself below. -->
	<div class="flex min-w-0 flex-col gap-3">
		<!-- Only the document's own roll starts open; ones further in start as a title line. -->
		<PianoRoll
			{notes}
			collapsed={depth > 0}
		/>
		{@render body()}
	</div>
{:else if graph}
	<!-- The network drawn from its rows; the rows themselves a click away. -->
	<div class="flex min-w-0 flex-col gap-3">
		<GraphView {graph} />
		<details
			class="au-graph-data"
			bind:open={graphData}
		>
			<summary
				class="cursor-pointer text-xs text-muted select-none hover:text-ink-soft"
			>
				{t('value.nodesAndEdges')}
			</summary>
			{#if graphData}
				<div class="mt-2">{@render body()}</div>
			{/if}
		</details>
	</div>
{:else if soundKey}
	<Playlist
		tracks={value as Record<string, unknown>[]}
		{soundKey}
		{path}
		{depth}
	/>
{:else if diffOf}
	<DiffView
		lists={diffOf}
		{path}
		{depth}
	/>
{:else if heatmap && axes}
	<!-- The grid drawn against its labelled axes, the numbers themselves below. -->
	<div class="flex min-w-0 flex-col gap-3">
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

{#snippet body()}
	{#if depth >= MAX_DEPTH && !revealed && shape.kind !== 'primitive'}
		<button
			class="rounded bg-tint px-1.5 py-0.5 text-xs text-ink-soft hover:bg-line"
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
	{:else if peaks}
		<!-- Peaks are numbers nobody reads one by one: the outline they draw. -->
		<div class="au-peaks flex max-w-3xl min-w-0 flex-col gap-1">
			<Waveform
				{peaks}
				progress={1}
				class="h-20 w-full"
			/>
			<span class="text-xs text-muted tabular-nums">
				{#if peaks.duration}
					{@const timed = (duration: string) =>
						t('value.waveformTimed', {
							count: peaks.min.length,
							n: peaks.min.length.toLocaleString(s.format.locale),
							duration
						})}
					<span aria-hidden="true">{timed(clock(peaks.duration))}</span>
					<span class="sr-only">
						{timed(spokenLength(peaks.duration, peaks.duration < 10))}
					</span>
				{:else}
					{t('value.waveform', {
						count: peaks.min.length,
						n: peaks.min.length.toLocaleString(s.format.locale)
					})}
				{/if}
			</span>
		</div>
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
				class="mb-1 text-xs text-muted"
				title={t('value.positionalTitle')}
			>
				{t('value.positional')}
			</div>
		{/if}
		<pre
			class="au-json max-h-128 overflow-auto rounded-lg bg-tint p-3 font-mono text-xs">{compactJson(
				value
			)}</pre>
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
			class="au-numbers font-mono text-[0.92em] tabular-nums {list.length
			<= NUMBERS_ON_A_LINE
				? 'whitespace-nowrap'
				: ''}"
		>
			[ {list.slice(0, NUMBERS_SHOWN).map(String).join(', ')}{list.length
			> NUMBERS_SHOWN
				? `, ${t('value.moreItems', {
						n: (list.length - NUMBERS_SHOWN).toLocaleString(s.format.locale)
					})}`
				: ''} ]
		</span>
	{:else if shape.kind === 'money'}
		<span class="au-money whitespace-nowrap tabular-nums">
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
		<div
			class="au-tuples flex flex-wrap gap-x-3 gap-y-1 font-mono text-[0.92em] tabular-nums"
		>
			{#each list.slice(0, NUMBERS_SHOWN) as t, i (i)}
				<span class="whitespace-nowrap">[{t.map(String).join(', ')}]</span>
			{/each}
			{#if list.length > NUMBERS_SHOWN}
				<span class="text-muted">
					{t('value.moreItems', {
						n: (list.length - NUMBERS_SHOWN).toLocaleString(s.format.locale)
					})}
				</span>
			{/if}
		</div>
	{:else if shape.kind === 'chips'}
		<div class="au-chips chips flex flex-wrap gap-1">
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
			n.toLocaleString(s.format.locale, { maximumFractionDigits: 6 })
		)}
		<TableView
			columns={t.columns}
			rows={t.rows}
			labels={t.labels}
			columnOverrides={{ [axes.rows.key]: { pinned: true } }}
			{path}
			{hint}
			{depth}
		/>
	{:else if shape.kind === 'table'}
		<!-- Keyed so switching between a plain table and a pivot doesn't carry filters across. -->
		{#key shape.pivot}
			<TableView
				columns={shape.columns}
				rows={shape.rows}
				pivot={shape.pivot}
				segments={shape.segments}
				labels={shape.labels}
				{path}
				{hint}
				{depth}
			/>
		{/key}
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
