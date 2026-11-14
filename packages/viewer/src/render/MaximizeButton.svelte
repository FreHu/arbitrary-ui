<script lang="ts">
	import IconMaximize from '~icons/lucide/maximize';
	import IconMinimize from '~icons/lucide/minimize';
	import { ICON_BUTTON } from './table-view';
	import { tooltip } from './tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Fills the window with a table, or with what `label` names, or restores it. */
	let {
		maximized,
		onclick,
		label = t('table.maximize'),
		title = t('table.maximizeTitle')
	}: {
		maximized: boolean;
		onclick: () => void;
		/** The button's name while it maximizes. */
		label?: string;
		/** Its tooltip then. */
		title?: string;
	} = $props();
</script>

<button
	class={ICON_BUTTON}
	aria-pressed={maximized}
	{onclick}
	aria-label={maximized ? t('table.restoreSize') : label}
	use:tooltip={maximized ? t('table.restoreSizeTitle') : title}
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

<style>
	@layer reset, base, components;
	@layer components {
		button :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
	}
</style>
