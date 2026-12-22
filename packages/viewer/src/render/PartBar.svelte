<script lang="ts">
	import type { DocumentPart } from '@arbitrary-ui/core/plugins';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Shows a strip above the preview while the document holds only the first items of a big file
	 * (DocumentPart): how many of how many, and Read all where the host can read the rest.
	 */
	let {
		part,
		onreadall
	}: {
		part: DocumentPart;
		/** Reads the whole file; unset where the host can't, and then the strip only says so. */
		onreadall?: () => void;
	} = $props();
	const n = (count: number) => formatCount(count, uiLanguage());
	let reading = $state(false);
</script>

<div
	class="au-part banner note screen-only banner-row"
	role="status"
>
	<div class="message">
		{t('app.partShown', {
			n: n(part.shown),
			count: part.shown,
			total: n(part.total)
		})}
	</div>
	{#if onreadall}
		<button
			class="link action read-all"
			disabled={reading}
			{@attach tooltip(() => t('app.readAllTitle', { total: n(part.total) }))}
			onclick={() => {
				reading = true;
				onreadall();
			}}
		>
			{reading ? t('app.readingAll') : t('app.readAll')}
		</button>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.read-all {
			font-weight: var(--weight-medium);
		}
	}
</style>
