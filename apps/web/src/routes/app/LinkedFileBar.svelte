<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Banner from './Banner.svelte';
	import type { FolderFile } from './address.ts';

	/**
	 * Shows a strip above the preview while a link's file in a folder can't open yet: why, and the button
	 * that lets it (reading the folder again, or opening it).
	 */
	let {
		link,
		problem,
		onaction,
		ondismiss
	}: {
		link: FolderFile;
		problem: 'reconnect' | 'unknown' | 'missing' | 'unsupported';
		onaction: () => void;
		ondismiss: () => void;
	} = $props();

	const values = $derived({ folder: link.folder, file: link.file });
</script>

<Banner
	tone="warn"
	centered
>
	{#if problem === 'reconnect'}
		{t('app.linkReconnect', values)}
	{:else if problem === 'unknown'}
		{t('app.linkUnknownFolder', values)}
	{:else if problem === 'missing'}
		{t('app.linkMissing', values)}
	{:else}
		{t('app.linkUnsupported', values)}
	{/if}
	{#snippet actions()}
		{#if problem === 'reconnect' || problem === 'unknown'}
			<button onclick={onaction}>
				{problem === 'reconnect'
					? t('app.linkReconnectButton')
					: t('app.linkOpenFolder')}
			</button>
		{/if}
		<button onclick={ondismiss}>
			{t('app.dismiss')}
		</button>
	{/snippet}
</Banner>
