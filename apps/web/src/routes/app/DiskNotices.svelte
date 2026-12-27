<script lang="ts">
	/**
	 * Says what happened to the open file on disk: changed there while edited here, gone, or no longer
	 * readable.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { reasonOf } from '@arbitrary-ui/core/infer/guards';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import Banner from './Banner.svelte';
	import { SIDECARS, type Sidecar } from '#web/workspace/workspace.svelte.ts';
	import type { FileOnDisk } from './file-on-disk.svelte.ts';

	let {
		onDisk,
		name,
		namesBeside,
		onsettle
	}: {
		onDisk: FileOnDisk;
		/** Names the file, as printed under the document. */
		name: string;
		/** Names the files beside it: its aui file, CSS and schema. */
		namesBeside: Record<Sidecar, string>;
		/** Ends a conflict over one of those: the reader's text written, or the one on disk shown. */
		onsettle: (kind: Sidecar, keep: 'mine' | 'theirs') => void;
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
{#each SIDECARS.filter((k) => onDisk.besideConflicts[k] !== undefined) as kind (kind)}
	<Banner
		tone="warn"
		centered
	>
		{t('app.conflictBeside', { name: namesBeside[kind] })}
		{#snippet actions()}
			<button onclick={() => onsettle(kind, 'theirs')}>
				{t('app.loadFromDisk')}
			</button>
			<button
				{@attach tooltip(() => t('app.keepMineBesideTitle'))}
				onclick={() => onsettle(kind, 'mine')}
			>
				{t('app.keepMine')}
			</button>
		{/snippet}
	</Banner>
{/each}
{#if onDisk.gone}
	<Banner tone="warn">
		{t('app.goneFromDisk', { name })}
	</Banner>
{:else if onDisk.rereadFailed}
	<Banner tone="warn">
		{t('app.rereadFailed', { name, reason: reasonOf(onDisk.rereadFailed) })}
	</Banner>
{/if}
