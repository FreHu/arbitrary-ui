<!--
	Shows a row of tabs over a CSV's tables, each named with how many rows it has: the picked one
	shows under them.
-->
<script lang="ts">
	import { optionsAt } from '@arbitrary-ui/core/infer/aui';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import type { TablePart } from '@arbitrary-ui/core/infer/table-parts';
	import { settings } from './context';
	import { showTabAfterKey } from './tab-keys';

	let {
		tables,
		picked,
		panel,
		onpick
	}: {
		tables: readonly TablePart[];
		/** Names the table shown, by its key. */
		picked: string;
		/** Holds the id of the element that shows the picked table. */
		panel: string;
		onpick: (key: string) => void;
	} = $props();

	const s = settings();
	const keys = $derived(tables.map((p) => String(p.at.at(-1))));
	const buttons: HTMLElement[] = $state([]);

	/** Arrows move along the tabs and show the one they land on, as a tab list's do. */
	const onkeydown = (e: KeyboardEvent, at: number) =>
		showTabAfterKey(e, at, buttons, (i) => onpick(keys[i]));
</script>

<div
	class="au-table-tabs tabs"
	role="tablist"
	aria-label={t('common.tables')}
>
	{#each tables as p, i (keys[i])}
		{const selected = $derived(keys[i] === picked)}
		<button
			bind:this={buttons[i]}
			type="button"
			role="tab"
			class={['au-table-tab tab', { 'au-table-tab-open': selected }]}
			aria-selected={selected}
			aria-controls={selected ? panel : undefined}
			tabindex={selected ? 0 : -1}
			onclick={() => onpick(keys[i])}
			onkeydown={(e) => onkeydown(e, i)}
		>
			{t('value.tableTab', {
				name: keyLabel(keys[i], s.format, optionsAt(s, p.at)?.label),
				n: formatCount(p.size, s.format.locale)
			})}
		</button>
	{/each}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.tabs {
			display: flex;
			flex-wrap: wrap;
			column-gap: 0.25rem;
			margin-bottom: 0.5rem;
			border-bottom: 1px solid var(--color-line);
		}
		/* Over the line under the tabs. */
		.tab {
			margin-bottom: -1px;
		}
	}
</style>
