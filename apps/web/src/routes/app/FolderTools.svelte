<script lang="ts">
	/**
	 * Shows, in a folder table's toolbar, how the folder shows (tree, flat, icon sizes), what its
	 * files make together, and New file and New folder where it can be changed.
	 */
	import IconFilePlus from '~icons/lucide/file-plus';
	import IconFolderPlus from '~icons/lucide/folder-plus';
	import IconListTree from '~icons/lucide/list-tree';
	import IconList from '~icons/lucide/list';
	import type { Component } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { iconFor } from '@arbitrary-ui/viewer/plugins';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { ICON_BUTTON } from '@arbitrary-ui/viewer/render/table/table-view';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { FOLDER_MODES, type FolderMode } from '#web/workspace/listing.ts';
	import type { Folders } from './folders.svelte.ts';
	import './segments.css';

	let { folders }: { folders: Folders } = $props();

	/**
	 * Gives each mode's button its label, and a tooltip where the label is a letter; tree and flat show
	 * an icon, their label the button's name and tooltip, to leave the toolbar room on one line.
	 */
	const LABELS: Record<
		FolderMode,
		() => { label: string; title?: string; icon?: Component }
	> = {
		tree: () => ({ label: t('table.tree'), icon: IconListTree }),
		flat: () => ({ label: t('app.folderFlat'), icon: IconList }),
		small: () => ({
			label: t('app.iconsSmall'),
			title: t('app.iconsSmallTitle')
		}),
		medium: () => ({
			label: t('app.iconsMedium'),
			title: t('app.iconsMediumTitle')
		}),
		large: () => ({
			label: t('app.iconsLarge'),
			title: t('app.iconsLargeTitle')
		})
	};
</script>

{#if folders.onShow}
	{const at = $derived(folders.onShow)}
	{const tg = $derived(folders.togetherOn)}
	<div
		class="folder-modes"
		role="group"
		aria-label={t('app.folderMode')}
	>
		{#each FOLDER_MODES as mode (mode)}
			{const { label, title, icon: Icon } = $derived(LABELS[mode]())}
			<button
				id="folder-mode-{mode}"
				class="segment small-label"
				aria-pressed={at.mode === mode}
				aria-label={title ?? (Icon ? label : undefined)}
				{@attach tooltip(() => title ?? (Icon ? label : undefined))}
				onclick={() => folders.show(at.id, at.dir, mode)}
			>
				{#if Icon}<span
						class="mode-icon"
						aria-hidden="true"
					>
						<Icon />
					</span>{:else}{label}{/if}
			</button>
		{/each}
		<!-- What its files make together: a click opens it as the document, in the preview. -->
		{#each folders.togetherTypes as type (type)}
			{const together = $derived(type.together!)}
			{const Icon = $derived(iconFor(together.icon))}
			<button
				class="segment small-label together-mode"
				aria-pressed={tg?.type === type && tg.id === at.id && tg.dir === at.dir}
				aria-label={together.label(folders.name(at.id))}
				{@attach tooltip(() => together.title())}
				onclick={() => inBackground(folders.openTogether(at.id, at.dir, type))}
			>
				{#if Icon}<span
						class="mode-icon"
						aria-hidden="true"
					>
						<Icon />
					</span>{/if}
				{together.name?.() ?? ''}
			</button>
		{/each}
	</div>
	{#if folders.changeable}
		<button
			id="folder-new-file"
			class="{ICON_BUTTON} tool"
			aria-label={t('folders.newFile')}
			{@attach tooltip(() => t('folders.newFile'))}
			onclick={() => inBackground(folders.create('file'))}
		>
			<IconFilePlus aria-hidden="true" />
		</button>
		<button
			id="folder-new-folder"
			class="{ICON_BUTTON} tool"
			aria-label={t('folders.newFolder')}
			{@attach tooltip(() => t('folders.newFolder'))}
			onclick={() => inBackground(folders.create('folder'))}
		>
			<IconFolderPlus aria-hidden="true" />
		</button>
	{/if}
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.folder-modes {
			display: flex;
			flex-shrink: 0;
		}
		.together-mode {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
			& :global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
	}
</style>
