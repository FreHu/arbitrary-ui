<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Banner from './Banner.svelte';

	/**
	 * Waits, above the document, for what to compare it with: the next text or file opened, however it is.
	 * The keyboard starts on Paste, so Ctrl+V works from there too.
	 */
	let {
		onpaste,
		onpick,
		oncancel
	}: {
		onpaste: () => void;
		onpick: () => void;
		oncancel: () => void;
	} = $props();

	const focused = (button: HTMLButtonElement) => button.focus();
</script>

<Banner
	tone="note"
	class="waits"
>
	{t('app.compareWithWhat')}
	{#snippet actions()}
		<button
			{@attach focused}
			onclick={onpaste}
		>
			{t('app.paste')}
		</button>
		<button onclick={onpick}>{t('app.openFiles')}</button>
		<button onclick={oncancel}>{t('common.cancel')}</button>
	{/snippet}
</Banner>
