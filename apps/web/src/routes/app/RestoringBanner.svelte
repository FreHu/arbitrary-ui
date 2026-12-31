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

{#snippet skip()}
	<button
		class="link skip-restore"
		{@attach tooltip(() => t('app.restoringSkipTitle'))}
		onclick={onskip}
	>
		{t('app.restoringSkip')}
	</button>
{/snippet}

<Banner
	tone="note"
	class="restoring"
	actions={onskip && skip}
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
</Banner>

<style>
	@layer reset, base, components;
	@layer components {
		/* A spinner has no baseline for the button to line up with. */
		:global(.restoring.banner-row) {
			align-items: center;
		}
		.skip-restore {
			font-weight: var(--weight-medium);
		}
	}
</style>
