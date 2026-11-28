<script lang="ts">
	/**
	 * Says once, at the top of the app, who the free license covers, with a link to the terms. It never
	 * blocks anything and stays away once dismissed. A valid key hides it; once a key expires it
	 * comes back, once more, for that key.
	 */
	import { resolve } from '$app/paths';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { load, save } from '@arbitrary-ui/core/input/storage';
	import type { License } from '#web/license.svelte.ts';
	import Banner from './Banner.svelte';

	let { license }: { license: License } = $props();

	const KEY = 'arbitrary-ui:license-notice';
	/** Names what the reader dismissed: the notice itself, or the one after a key expired. */
	const marker = $derived(
		license.check?.valid === false && license.check.reason === 'expired'
			? `expired:${license.check.license?.id}`
			: 'free'
	);
	let dismissed = $state(load(KEY));
	const shown = $derived(
		license.checked && !license.check?.valid && dismissed !== marker
	);
</script>

{#if shown}
	<Banner
		tone="note"
		centered
		class="au-license-notice"
	>
		{t('license.notice')}
		<a
			href={resolve('/business')}
			target="_blank"
			rel="noopener"
			class="link"
		>
			{t('license.noticeLink')}
		</a>
		{#snippet actions()}
			<button
				onclick={() => {
					dismissed = marker;
					save(KEY, marker);
				}}
			>
				{t('app.dismiss')}
			</button>
		{/snippet}
	</Banner>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.link {
			text-decoration-line: underline;
		}
	}
</style>
