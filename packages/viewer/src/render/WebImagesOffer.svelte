<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { countFormatter, settings } from './context';
	import type { WebImages } from './web-images.svelte';

	/**
	 * Over markdown whose images from the web don't show (WebMedia off): how many, what loading
	 * them tells, and the choice to show them now or always. Where the host's page blocks the web,
	 * only that they can't show here.
	 */
	let { images }: { images: WebImages } = $props();

	const s = settings();
	const count = $derived(images.count);
	const formatCount = countFormatter();
	const n = $derived(formatCount(count));
</script>

{#if count && !images.shown && !s.webMedia?.on}
	<div
		class="au-web-images offer"
		role="note"
	>
		{#if s.blocksWebMedia}
			<p>{t('webMedia.imagesBlocked', { count, n })}</p>
		{:else}
			<p>{t('webMedia.imagesOffer', { count, n })}</p>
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
		{/if}
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.offer {
			display: flex;
			max-width: 80ch;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem 1rem;
			padding: 0.5rem 0.75rem;
			border-radius: var(--radius-lg);
			background-color: var(--color-subtle);
			color: var(--color-muted);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.offer p {
			flex: 1 1 20rem;
		}
		.answers {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
		}
		.answers button {
			padding-block: 0.125rem;
			color: var(--color-ink-soft);
		}
	}
</style>
