<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter, settings } from './context';
	import type { WebImages } from './web-images.svelte';

	/**
	 * Appears over markdown whose images from the web don't show (WebMedia off): how many, what loading
	 * them tells, and the choice to show them now or always.
	 */
	let { images }: { images: WebImages } = $props();

	const s = settings();
	const count = $derived(images.count);
	const formatCount = countFormatter();
	const n = $derived(formatCount(count));
</script>

{#if count && !images.shown && !s.webMedia?.on}
	<div
		class="au-web-images ask-note offer"
		role="note"
	>
		<p>{t('webMedia.privacy')} {t('webMedia.imagesOffer', { count, n })}</p>
		<div class="answers">
			<button
				class="secondary-button"
				onclick={() => (images.shown = true)}
			>
				{t('webMedia.imagesShow', { count })}
			</button>
			{#if s.webMedia}
				<button
					class="secondary-button"
					title={t('webMedia.alwaysNote')}
					onclick={() => s.webMedia?.turnOn()}
				>
					{t('webMedia.always')}
				</button>
			{/if}
		</div>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.offer {
			max-width: 80ch;
		}
		.answers {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
		}
	}
</style>
