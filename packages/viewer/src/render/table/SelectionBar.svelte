<!-- Table selection action bar. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconCopy from '~icons/lucide/copy';
	import IconDownload from '~icons/lucide/download';
	import { countFormatter } from '../context';
	import type { RowCommand } from './row-commands';
	import SelectionActions from './SelectionActions.svelte';
	import SelectionCount from './SelectionCount.svelte';
	import type { RowSelection } from './selection.svelte';
	import { ICON_BUTTON } from './table-view';
	import { tooltip } from '../tooltip.svelte.ts';

	let {
		sel,
		total,
		pickedColumns,
		canCopy,
		oncopy,
		oncopyas,
		ondownload,
		commands
	}: {
		sel: RowSelection;
		/** Counts the rows there are to pick, over all pages. */
		total: number;
		/** Counts the columns a copy takes, shown while any are picked. */
		pickedColumns: number;
		/** Tells whether anything is picked to copy. */
		canCopy: boolean;
		/** Copies what is picked as Ctrl+C does. */
		oncopy: () => void;
		/** Opens Copy as… under the button. */
		oncopyas: (at: Element) => void;
		/** Downloads what is picked as CSV; unset where the page can't save. */
		ondownload?: () => void;
		/** Lists the host's commands on all the picked rows. */
		commands: readonly RowCommand[];
	} = $props();

	const fmtCount = countFormatter();
</script>

<div class="au-selection tool-row">
	<SelectionCount
		selected={sel.rows.length}
		{total}
	/>
	{#if sel.columns.size}
		<span class="picked-columns">
			{t('table.columnsPicked', {
				n: fmtCount(pickedColumns),
				count: pickedColumns
			})}
		</span>
	{/if}
	<!-- Copy as Ctrl+C does; Copy as… for a format of its own. -->
	<button
		class="{ICON_BUTTON} csv"
		disabled={!canCopy}
		{@attach tooltip(() => t('table.copyTableTitle'))}
		onclick={oncopy}
	>
		<IconCopy aria-hidden="true" />
		<span>{t('common.copy')}</span>
	</button>
	<button
		class="{ICON_BUTTON} csv"
		disabled={!canCopy}
		{@attach tooltip(() => t('table.copyAsTitle'))}
		onclick={(e) => oncopyas(e.currentTarget)}
	>
		<span>{t('table.copyAsButton')}</span>
	</button>
	{#if ondownload}
		<button
			class="{ICON_BUTTON} csv"
			disabled={!canCopy}
			aria-label={t('table.downloadCsv')}
			{@attach tooltip(() => t('table.downloadCsv'))}
			onclick={ondownload}
		>
			<IconDownload aria-hidden="true" />
			<span>{t('table.csv')}</span>
		</button>
	{/if}
	<SelectionActions
		{sel}
		{commands}
	/>
	<span class="keys keys-only">
		{t('table.selectionKeys')}
	</span>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.keys {
			@media (width < 40rem) {
				display: none;
			}
		}
		/* An icon, then its words. */
		.csv > span {
			margin-left: 0.25rem;
		}
	}
</style>
