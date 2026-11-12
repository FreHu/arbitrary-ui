<script lang="ts">
	import IconMaximize from '~icons/lucide/maximize';
	import IconMinimize from '~icons/lucide/minimize';
	import { ICON_BUTTON } from './table-view';
	import { tooltip } from './tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	/** Fills the window with the table, or restores it. */
	let { maximized, onclick }: { maximized: boolean; onclick: () => void } =
		$props();
</script>

<button
	class={ICON_BUTTON}
	aria-pressed={maximized}
	{onclick}
	aria-label={maximized ? t('table.restoreSize') : t('table.maximize')}
	use:tooltip={maximized
		? t('table.restoreSizeTitle')
		: t('table.maximizeTitle')}
>
	{#if maximized}
		<IconMinimize
			class="size-3.5"
			aria-hidden="true"
		/>
	{:else}
		<IconMaximize
			class="size-3.5"
			aria-hidden="true"
		/>
	{/if}
</button>
