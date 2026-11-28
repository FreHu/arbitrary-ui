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
	<div
		class="au-license-notice banner note screen-only notice"
		role="status"
	>
		<span class="notice-text">
			{t('license.notice')}
			<a
				href={resolve('/business')}
				target="_blank"
				rel="noopener"
				class="link"
			>
				{t('license.noticeLink')}
			</a>
		</span>
		<button
			class="notice-action"
			onclick={() => {
				dismissed = marker;
				save(KEY, marker);
			}}
		>
			{t('app.dismiss')}
		</button>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.notice {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.notice-text {
			min-width: 0;
			flex: 1;
		}
		.link {
			text-decoration-line: underline;
		}
		.notice-action {
			padding: 0.125rem 0.5rem;
			border-radius: var(--radius-sm);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
	}
</style>
