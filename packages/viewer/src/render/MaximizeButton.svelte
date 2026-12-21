<script lang="ts">
	import IconMaximize from '~icons/lucide/maximize';
	import IconMinimize from '~icons/lucide/minimize';
	import { ICON_BUTTON } from './table/table-view';
	import { tooltip } from './tooltip.svelte.ts';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Fills the window with a table, or with what `label` names, or restores it. */
	let {
		maximized,
		onclick,
		label = t('common.maximize'),
		title = t('common.maximizeTitle'),
		restoreTitle = t('table.restoreSizeTitle'),
		class: className = ICON_BUTTON
	}: {
		maximized: boolean;
		onclick: () => void;
		/** Sets its look: a toolbar's tool button unless it sits elsewhere (a code block's corner). */
		class?: string;
		/** Sets the button's name while it maximizes. */
		label?: string;
		/** Sets its tooltip then. */
		title?: string;
		/** Sets its tooltip while it restores: the keys that restore too. */
		restoreTitle?: string;
	} = $props();
</script>

<button
	class={className}
	aria-pressed={maximized}
	{onclick}
	aria-label={maximized ? t('table.restoreSize') : label}
	{@attach tooltip(() => (maximized ? restoreTitle : title))}
>
	{#if maximized}
		<IconMinimize
			class="icon"
			aria-hidden="true"
		/>
	{:else}
		<IconMaximize
			class="icon"
			aria-hidden="true"
		/>
	{/if}
</button>
