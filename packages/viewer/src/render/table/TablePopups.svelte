<script lang="ts">
	// Shows a table's popups: its open menu, the note being written, a column's settings panel, and a
	// column's filter. Each closes back to the table, whose keys then work again (`onclosed`).
	import { isPrimitive, type ColumnKey } from '@arbitrary-ui/core/infer/shape';
	import type { ColumnFilter } from '@arbitrary-ui/core/infer/filters';
	import ColumnSettings from './ColumnSettings.svelte';
	import ContextMenu from '../ContextMenu.svelte';
	import FilterMenu from './FilterMenu.svelte';
	import type { ColumnFilters } from './filters.svelte';
	import NoteEditor from './NoteEditor.svelte';
	import type { TableMenus } from './table-menus.svelte';

	let {
		menus,
		filters,
		labelOf,
		formatted,
		mixedMoney,
		edgeText,
		onfilter,
		onclosed
	}: {
		menus: TableMenus;
		filters: ColumnFilters;
		labelOf: (c: ColumnKey) => string;
		/** Writes a value as the column shows it. */
		formatted: (c: ColumnKey, v: unknown) => string;
		/** Tells whether the column's amounts are in more than one currency: no bars then. */
		mixedMoney: (c: ColumnKey) => boolean;
		/** Writes a bar's edge: an amount as shown in its column, a time as its day. */
		edgeText: (c: ColumnKey, n: number, dates: boolean) => string;
		/** Sets the column's filter, or clears it. */
		onfilter: (c: ColumnKey, f: ColumnFilter | undefined) => void;
		/** Says a popup closed. */
		onclosed: () => void;
	} = $props();
</script>

{#if menus.menu}
	<ContextMenu
		x={menus.menu.x}
		y={menus.menu.y}
		items={menus.items}
		onclose={() => {
			menus.menu = undefined;
			onclosed();
		}}
	/>
{/if}

{#if menus.noteEditing && menus.noteKeyField !== undefined}
	{@const ne = menus.noteEditing}
	<NoteEditor
		x={ne.x}
		y={ne.y}
		title={ne.title}
		text={menus.editedNote()}
		onsave={(text) => {
			menus.saveNote(text);
			onclosed();
		}}
		onclose={() => {
			menus.noteEditing = undefined;
			onclosed();
		}}
	/>
{/if}

{#if menus.settingsPanel}
	<ColumnSettings
		panel={menus.settingsPanel}
		onclose={() => {
			menus.settingsOf = undefined;
			onclosed();
		}}
	/>
{/if}

{#if filters.popup && filters.choices}
	{@const c = filters.popup.column}
	{@const spread = filters.distributionOf(c)}
	<FilterMenu
		x={filters.popup.x}
		y={filters.popup.y}
		label={labelOf(c)}
		kind={filters.choices.kind}
		values={filters.choices.values}
		range={filters.choices.range}
		days={filters.choices.days}
		unique={filters.choices.unique}
		empties={filters.choices.empties}
		format={(v) => (isPrimitive(v.sample) ? formatted(c, v.sample) : v.key)}
		bins={spread?.kind === 'bins' && !mixedMoney(c) ? spread : undefined}
		edgeText={(n, dates) => edgeText(c, n, dates)}
		current={filters.active.get(c)}
		onchange={(f) => onfilter(c, f)}
		onclose={() => {
			filters.close();
			onclosed();
		}}
		{...menus.footerOf(c)}
		naming={menus.namingOf(c)}
	/>
{/if}
