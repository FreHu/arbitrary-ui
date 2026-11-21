<script lang="ts">
	// Switches how a table's items show, from its toolbar or from above its code: as rows, as cards
	// (with how many sit side by side), or as code. Leaves out code where the host has no code view.
	import type { Component } from 'svelte';
	import IconBraces from '~icons/lucide/braces';
	import IconLayoutGrid from '~icons/lucide/layout-grid';
	import IconTable from '~icons/lucide/table';
	import { MAX_CARDS_PER_ROW } from '@arbitrary-ui/core/infer/hints';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
	import { ICON_BUTTON, type TableMode } from './table-view';
	import { tooltip } from './tooltip';

	let {
		mode,
		perRow = 1,
		withCode,
		small = false,
		onmode,
		onperrow
	}: {
		mode: TableMode;
		/** Counts the cards side by side, for the number box shown beside Cards. */
		perRow?: number;
		/** Offers Code: where the host can show the items as code. */
		withCode: boolean;
		/** Draws the buttons as a code block's small ones, above the code. */
		small?: boolean;
		onmode: (mode: TableMode) => void;
		onperrow?: (n: number) => void;
	} = $props();

	const MODES: [TableMode, PlainKey, PlainKey, Component][] = [
		['rows', 'table.modeRows', 'table.modeRowsTitle', IconTable],
		['cards', 'table.modeCards', 'table.modeCardsTitle', IconLayoutGrid],
		['code', 'table.modeCode', 'table.modeCodeTitle', IconBraces]
	];
	const shown = $derived(MODES.filter(([m]) => m !== 'code' || withCode));
</script>

<div
	class="au-table-modes modes"
	class:small
	role="group"
	aria-label={t('table.showAs')}
>
	{#each shown as [m, name, title, Icon] (m)}
		<button
			class={small ? 'code-tool' : `${ICON_BUTTON} tool`}
			class:on={!small && mode === m}
			aria-pressed={mode === m}
			aria-label={t(name)}
			use:tooltip={t(title)}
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
			value={perRow}
			aria-label={t('table.cardsPerRow')}
			use:tooltip={t('table.cardsPerRowTitle')}
			oninput={(e) => {
				const n = e.currentTarget.valueAsNumber;
				if (Number.isInteger(n) && n >= 1 && n <= MAX_CARDS_PER_ROW)
					onperrow(n);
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
			&.small {
				gap: 0.25rem;
			}
		}
		.per-row {
			width: 3.25rem;
			margin-left: 0.25rem;
			padding-block: 0.125rem;
			font-variant-numeric: tabular-nums;
		}
	}
</style>
