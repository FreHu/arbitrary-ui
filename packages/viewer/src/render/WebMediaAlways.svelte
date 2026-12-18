<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { settings } from './context';

	/**
	 * Offers to load what the data names on the web from now on, in every note that asks about it.
	 * Shows nothing in a host that can't remember the choice.
	 */
	const s = settings();
</script>

{#if s.webMedia}
	<button
		class="secondary-button"
		title={t('webMedia.alwaysNote')}
		onclick={() => s.webMedia?.turnOn()}
	>
		{t('webMedia.always')}
	</button>
{/if}
