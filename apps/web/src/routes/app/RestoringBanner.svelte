<script lang="ts">
	/**
	 * Says the last visit's folders and file are coming back, naming the folder it waits on; once it
	 * has taken long enough to be stuck, offers to go on without them.
	 */
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import Banner from './Banner.svelte';

	let {
		folder,
		locale,
		onskip
	}: {
		/** Names the folder listing, and how many entries it has seen. */
		folder?: { name: string; seen: number };
		locale?: string;
		/** Goes on without what's still restoring; unset until that is offered. */
		onskip?: () => void;
	} = $props();
</script>

<Banner
	tone="note"
	class="restoring"
>
	<span class="au-loading">
		<span
			class="au-spinner"
			aria-hidden="true"
		></span>
		{folder
			? t('app.restoringFolder', {
					name: folder.name,
					count: folder.seen,
					n: formatCount(folder.seen, locale)
				})
			: t('app.restoring')}
	</span>
	{#if onskip}
		<button
			class="link skip-restore"
			{@attach tooltip(() => t('app.restoringSkipTitle'))}
			onclick={onskip}
		>
			{t('app.restoringSkip')}
		</button>
	{/if}
</Banner>

<style>
	@layer reset, base, components;
	@layer components {
		/* What's restoring, and the way on without it at the end of the strip. */
		:global(.restoring) {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			& > .au-loading {
				flex: 1;
				min-width: 0;
			}
			& > .skip-restore {
				flex-shrink: 0;
				font-weight: var(--weight-medium);
			}
		}
	}
</style>
