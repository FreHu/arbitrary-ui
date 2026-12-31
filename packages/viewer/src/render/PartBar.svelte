<script lang="ts">
	import type { DocumentPart } from '@arbitrary-ui/core/plugins';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Shows a strip above the preview while the document holds only the first items of a big file
	 * (DocumentPart): how many of how many, and Read all where the host can read the rest. It prints
	 * with the document, saying there that its totals count no more.
	 */
	let {
		part,
		onreadall,
		counted = false
	}: {
		part: DocumentPart;
		/** Says on screen too what totals, charts and filters count: for a page whose reader can't read the rest. */
		counted?: boolean;
		/** Reads the whole file; unset where the host can't, and then the strip only says so. */
		onreadall?: () => void;
	} = $props();
	const n = (count: number) => formatCount(count, uiLanguage());
	let reading = $state(false);
</script>

<div
	class="au-part banner note banner-row"
	role="status"
>
	<div class="message">
		<span>
			{t('app.partShown', {
				n: n(part.shown),
				count: part.shown,
				total: n(part.total)
			})}
		</span>
		<span class={{ counted: true, 'on-paper': !counted }}>
			{t('app.partCounted')}
		</span>
	</div>
	{#if onreadall}
		<div class="actions">
			<button
				class="link read-all screen-only"
				disabled={reading}
				{@attach tooltip(() => t('app.readAllTitle', { total: n(part.total) }))}
				onclick={() => {
					reading = true;
					onreadall();
				}}
			>
				{reading ? t('app.readingAll') : t('app.readAll')}
			</button>
		</div>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.read-all {
			font-weight: var(--weight-medium);
		}
		.on-paper {
			display: none;
			@media print {
				display: inline;
			}
		}
	}
</style>
