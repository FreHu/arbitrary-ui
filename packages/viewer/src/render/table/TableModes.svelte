<script lang="ts">
	// Switches how a table's items show, from its toolbar or from above its tiles or code: as rows, as
	// cards (with how many sit side by side), as tiles where they hold pictures, or as code. Leaves out
	// code where the host has no code view.
	import type { Component } from 'svelte';
	import IconBraces from '~icons/lucide/braces';
	import IconLayoutGrid from '~icons/lucide/layout-grid';
	import IconImages from '~icons/lucide/images';
	import IconTable from '~icons/lucide/table';
	import { MAX_CARDS_PER_ROW } from '@arbitrary-ui/core/infer/aui';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
	import { ICON_BUTTON, type TableMode } from './table-view';
	import { tooltip } from '../tooltip.svelte.ts';

	let {
		mode,
		perRow,
		fitted,
		withTiles = false,
		withCode,
		onmode,
		onperrow
	}: {
		mode: TableMode;
		/** Counts the cards side by side at most, for the number box beside Cards; undefined: as many as fit. */
		perRow?: number;
		/** Counts the cards a line holds as laid out: the box shows it greyed while no number is set. */
		fitted?: number;
		/** Offers Tiles: where the items hold pictures, or the file shows them as tiles. */
		withTiles?: boolean;
		/** Offers Code: where the host can show the items as code. */
		withCode: boolean;
		onmode: (mode: TableMode) => void;
		/** Sets the number; undefined goes back to as many as fit. */
		onperrow?: (n: number | undefined) => void;
	} = $props();

	// A table needs no more said than its name: its tooltip is the name.
	const MODES: [TableMode, PlainKey, PlainKey, Component][] = [
		['table', 'common.table', 'common.table', IconTable],
		['cards', 'table.modeCards', 'table.modeCardsTitle', IconLayoutGrid],
		['tiles', 'table.modeTiles', 'table.modeTilesTitle', IconImages],
		['code', 'table.modeCode', 'table.modeCodeTitle', IconBraces]
	];
	const shown = $derived(
		MODES.filter(
			([m]) => (m !== 'code' || withCode) && (m !== 'tiles' || withTiles)
		)
	);
</script>

<div
	class="au-table-modes modes"
	role="group"
	aria-label={t('common.showAs')}
>
	{#each shown as [m, name, title, Icon] (m)}
		<button
			class={[`${ICON_BUTTON} tool`, { on: mode === m }]}
			aria-pressed={mode === m}
			aria-label={t(name)}
			{@attach tooltip(() => t(title))}
			onclick={() => mode !== m && onmode(m)}
		>
			<Icon aria-hidden="true" />
		</button>
	{/each}
	{#if mode === 'cards' && onperrow}
		<input
			type="number"
			min="1"
			max={MAX_CARDS_PER_ROW}
			class="form-control per-row"
			value={perRow ?? ''}
			placeholder={perRow === undefined && fitted ? String(fitted) : undefined}
			aria-label={t('table.cardsPerRow')}
			{@attach tooltip(() => t('table.cardsPerRowTitle'))}
			oninput={(e) => {
				const n = e.currentTarget.valueAsNumber;
				if (Number.isInteger(n) && n >= 1 && n <= MAX_CARDS_PER_ROW)
					onperrow(n);
			}}
			onchange={(e) => {
				// Left empty, as many as fit: while typing, emptied on the way to another number, it waits.
				if (e.currentTarget.value === '') onperrow(undefined);
			}}
		/>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.modes {
			display: inline-flex;
			align-items: center;
			gap: 0.125rem;
			@media (pointer: coarse) {
				gap: 0.75rem;
			}
		}
		/* A number to type, or step with the arrow keys: no spin buttons taking its room. */
		.per-row {
			width: 2.25rem;
			margin-left: 0.25rem;
			padding-block: 0.125rem;
			text-align: center;
			font-variant-numeric: tabular-nums;
			appearance: textfield;
			&::-webkit-inner-spin-button,
			&::-webkit-outer-spin-button {
				appearance: none;
				margin: 0;
			}
			/* A card is at least 16rem wide (TableView's .au-cards-grid): on a phone one fits, whatever the number. */
			@media (width < 36rem) {
				display: none;
			}
		}
	}
</style>
