<script lang="ts">
	/**
	 * Says what happened to the open file on disk: changed there while edited here, gone, or no longer
	 * readable.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import Banner from './Banner.svelte';
	import type { FileOnDisk } from './file-on-disk.svelte.ts';

	let {
		onDisk,
		name
	}: {
		onDisk: FileOnDisk;
		/** Names the file, as printed under the document. */
		name: string;
	} = $props();
</script>

{#if onDisk.conflict}
	<Banner
		tone="warn"
		centered
	>
		{t('app.conflict')}
		{#snippet actions()}
			<button onclick={() => onDisk.takeConflict()}>
				{t('app.loadFromDisk')}
			</button>
			<button
				{@attach tooltip(() => t('app.keepMineTitle'))}
				onclick={() => (onDisk.conflict = undefined)}
			>
				{t('app.keepMine')}
			</button>
		{/snippet}
	</Banner>
{/if}
{#if onDisk.gone}
	<Banner tone="warn">
		{t('app.goneFromDisk', { name })}
	</Banner>
{:else if onDisk.rereadFailed}
	<Banner tone="warn">
		{t('app.rereadFailed', { name, reason: onDisk.rereadFailed })}
	</Banner>
{/if}
