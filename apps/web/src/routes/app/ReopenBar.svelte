<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Banner from './Banner.svelte';

	/**
	 * Offers, on a new visit, the remembered file shown last, which the browser won't let the page read
	 * yet: the click asks for access and opens it. Nothing of the file shows before.
	 */
	let {
		name,
		onreopen,
		ondismiss
	}: {
		name: string;
		onreopen: () => void;
		ondismiss: () => void;
	} = $props();
</script>

<Banner
	tone="note"
	centered
>
	{t('app.reopenLast', { name })}
	{#snippet actions()}
		<button onclick={onreopen}>
			{t('app.reopenLastButton', { name })}
		</button>
		<button onclick={ondismiss}>
			{t('app.dismiss')}
		</button>
	{/snippet}
</Banner>
