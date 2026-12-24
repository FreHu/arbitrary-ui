<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Banner from './Banner.svelte';

	/**
	 * Offers, over a text just pasted, what it took the place of: to compare it with the text pasted before,
	 * or to go back to a comparison. Neither is in a file, so nothing else brings them back.
	 */
	let {
		was,
		ontake,
		ondismiss
	}: {
		was: 'text' | 'comparison';
		ontake: () => void;
		ondismiss: () => void;
	} = $props();
</script>

<Banner
	tone="note"
	centered
>
	{t(was === 'text' ? 'app.pastedBefore' : 'app.pastedOverComparison')}
	{#snippet actions()}
		<button onclick={ontake}>
			{t(was === 'text' ? 'folders.compare' : 'app.backToComparison')}
		</button>
		<button onclick={ondismiss}>
			{t('app.dismiss')}
		</button>
	{/snippet}
</Banner>
