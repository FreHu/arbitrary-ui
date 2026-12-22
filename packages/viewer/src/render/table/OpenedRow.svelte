<script lang="ts">
	// Shows what a row's opened cell holds, in a line of its own below the row: one cell across the
	// table, or a comparison's whole row, each column's value under its own heading. Made only for a
	// row with something open, so the rows around it pay nothing for it.
	import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
	import {
		KEY_COLUMN,
		unwrap,
		type ColumnKey,
		type Row
	} from '@arbitrary-ui/core/infer/shape';
	import { markNotInPlace, pathAttr, settings } from '../context';
	import JsonDocument from '../JsonDocument.svelte';
	import type { PlaceOf } from './cells';
	import type { PinOffsets } from './pins.svelte';
	import Primitive from '../Primitive.svelte';
	import { PIN_SELECT, type Strip } from './table-view';
	import Value from '../Value.svelte';
	import RenameField from './RenameField.svelte';
	import type { FieldClose, RowEdit } from './row-commands';
	import { untrack } from 'svelte';

	let {
		row,
		path,
		depth,
		optionsOf,
		compared,
		open
	}: {
		row: Row;
		/** Holds the table's path, which a compared row's values sit under. */
		path: Path;
		/** Holds the table's depth: what opens sits one deeper. */
		depth: number;
		optionsOf: (c: ColumnKey) => FieldOptions | undefined;
		/** Opens the whole row, a comparison's: the columns the table draws, and how they are pinned. */
		compared?: { strip: Strip; selecting: boolean; pins: PinOffsets };
		/** Opens one cell across the table. */
		open?: {
			column: ColumnKey;
			/** Counts the cells in a row, which the opened cell spans. */
			span: number;
			/** Holds the scroll box's inner width, which the opened value is held to as it scrolls. */
			width: number;
			/** Holds what a reference in the cell names, shown in its place. */
			ref: { value: unknown; path?: Path } | undefined;
			/** Holds where the opened value sits in the document. */
			at: Path;
			/** Tells whether the cell holds text, shown whole here. */
			long: boolean;
			/** Names the value as the cell's Primitive does. */
			key: string | undefined;
			/** Holds the object the value came from, so its siblings (a currency) apply. */
			parent: unknown;
			/** Finds where the cells of the rows it holds sit, for rows taken from a table elsewhere (a group's items). */
			places?: PlaceOf;
			/** Changes the value here, in place of showing it. */
			field?: { edit: RowEdit; ondone: (how: FieldClose) => void };
			/** Hears a click or a double-click on a text, which may start changing it. */
			onpress?: (e: MouseEvent) => void;
		};
	} = $props();

	const s = settings();
	// A row is a comparison's as long as it is open.
	if (untrack(() => compared)) markNotInPlace('compared');
</script>

{#if compared}
	{const { strip, pins } = $derived(compared)}
	<tr>
		{#if compared.selecting}
			<td
				class="opened {pins.attrs(PIN_SELECT).class}"
				style={pins.attrs(PIN_SELECT).style}
			></td>
		{/if}
		{#snippet comparedCell(c: ColumnKey)}
			{const v = $derived(row.cells[c])}
			{const pa = $derived(pins.attrs(c))}
			<td
				class="opened compared-cell {pa.class}"
				style={pa.style}
			>
				{#if c !== KEY_COLUMN && unwrap(v) !== v}
					<!-- JSON in a string: a document of its own. -->
					<JsonDocument
						value={unwrap(v)}
						key={String(row.key)}
						path={[...path, row.key, c]}
						fieldOptions={optionsOf(c)}
						depth={depth + 1}
					/>
				{:else if c !== KEY_COLUMN && typeof v === 'string'}
					<!-- All of a text, as a cell opened by itself shows it. -->
					<Primitive
						key={String(row.key)}
						value={v}
						parent={row.cells}
						path={[...path, row.key, c]}
						fieldOptions={optionsOf(c)}
						open
					/>
				{:else if c !== KEY_COLUMN && v !== undefined}
					<Value
						value={v}
						key={String(row.key)}
						parent={row.cells}
						path={[...path, row.key, c]}
						fieldOptions={optionsOf(c)}
						depth={depth + 1}
					/>
				{/if}
			</td>
		{/snippet}
		{#each strip.lead as c (c)}
			{@render comparedCell(c)}
		{/each}
		{#if strip.before > 0}
			<td
				class="au-gap opened gap"
				aria-hidden="true"
			></td>
		{/if}
		{#each strip.shown as c (c)}
			{@render comparedCell(c)}
		{/each}
		{#if strip.after > 0}
			<td
				class="au-gap opened gap"
				aria-hidden="true"
			></td>
		{/if}
		{#each strip.trail as c (c)}
			{@render comparedCell(c)}
		{/each}
	</tr>
{:else if open}
	{const { column, ref, at } = $derived(open)}
	{const v = $derived(row.cells[column])}
	<tr>
		<td
			colspan={open.span}
			data-path={pathAttr(s, at)}
			class="opened open-cell"
			onclick={open.long ? open.onpress : undefined}
			ondblclick={open.long ? open.onpress : undefined}
		>
			<div
				class="open-body"
				style:width="{open.width - 24}px"
			>
				{#if open.field}
					<RenameField
						edit={open.field.edit}
						ondone={open.field.ondone}
					/>
				{:else if !ref && open.long}
					<Primitive
						key={open.key}
						value={v}
						parent={open.parent}
						path={at}
						fieldOptions={optionsOf(column)}
						open
					/>
				{:else if !ref && unwrap(v) !== v}
					<JsonDocument
						value={unwrap(v)}
						key={column}
						path={at}
						fieldOptions={optionsOf(column)}
						depth={depth + 1}
					/>
				{:else}
					<Value
						value={ref ? ref.value : v}
						key={column}
						parent={row.cells}
						path={at}
						fieldOptions={optionsOf(column)}
						depth={depth + 1}
						places={ref ? undefined : open.places}
					/>
				{/if}
			</div>
		</td>
	</tr>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		/* An opened row's cells, set apart from the rows around them. */
		.opened {
			border-bottom: 1px solid var(--color-line);
			background-color: color-mix(
				in oklab,
				var(--color-subtle) 60%,
				transparent
			);
		}
		.gap {
			padding: 0;
		}
		.compared-cell {
			padding: 0.75rem;
			vertical-align: top;
		}
		.open-cell {
			padding: 0.75rem;
		}
		.open-body {
			position: sticky;
			left: 0.75rem;
		}
	}
</style>
