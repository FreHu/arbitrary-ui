<script lang="ts">
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconSave from '~icons/lucide/save';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { fileLocaleItem } from '../document/file-locale';
	import type { ViewStatus } from '../document/view-status.svelte';
	import ContextMenu from './ContextMenu.svelte';
	import { below } from './floating';
	import type { MenuItem } from './menu';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Offers the view's button, for a host with a line of its own above the viewer: Save view, its
	 * icon amber and filled while what the reader changed in the view isn't saved; beside it, a menu
	 * with Save view, Always save and Discard, the document's heading, which a document without one has
	 * nowhere else to get, the locale the file is written in, and the aui files the options come from. In place of the strips that would
	 * show above the document.
	 */
	let {
		status,
		locale,
		first = [],
		class: buttonClass = ''
	}: {
		status: ViewStatus;
		/** Picks how the counts of options read. */
		locale?: string;
		/** Lists the host's own items, above the view's: commands its line has no room for on a phone. */
		first?: readonly MenuItem[];
		/** Sets the buttons' classes, to match the host's other buttons. */
		class?: string;
	} = $props();

	/** Holds where the menu opens; undefined while it's closed. */
	let at = $state<{ x: number; y: number }>();
	let arrow = $state<HTMLButtonElement>();
	const open = () => (at = at ? undefined : below(arrow!));

	const blocked = $derived(status.invalid || !status.save);
	/** Says where Save view writes, that it asks which file first, or why it can't. */
	const saveTitle = $derived.by(() => {
		if (status.invalid)
			return t('app.saveViewInvalid', { file: status.file ?? '' });
		return status.file
			? t('app.saveViewTitle', { file: status.file })
			: t('app.saveViewPickTitle');
	});
	/** Says where the options come from, or that nothing waits to be saved. */
	const quietTitle = $derived(
		status.auiFiles.length
			? t('app.auiFilesUsed', {
					files: status.auiFiles
						.map((f) =>
							t('app.auiFileUsed', {
								file: f.file,
								n: formatCount(f.options, locale),
								count: f.options
							})
						)
						.join(', ')
				})
			: t('app.viewNothingToSave')
	);

	const items = $derived<MenuItem[]>([
		...(first.length ? [...first, { separator: true } as const] : []),
		{
			label: t('app.saveView'),
			disabled: !status.unsaved || blocked,
			onclick: () => status.save?.()
		},
		...(status.always
			? [
					{
						label: t('app.saveViewAlways'),
						disabled: blocked,
						onclick: () => status.always?.()
					}
				]
			: []),
		{
			label: t('app.discardViewChanges'),
			disabled: !status.unsaved,
			onclick: () => status.discard?.()
		},
		{ separator: true },
		{
			label: t('app.documentHeading'),
			disabled: !status.editHeading,
			onclick: () => status.editHeading?.()
		},
		...(status.fileLocale ? [fileLocaleItem(status.fileLocale)] : []),
		...(status.auiFiles.length
			? [
					{ separator: true } as const,
					{ heading: t('app.optionsFrom') },
					...status.auiFiles.map((f) => ({
						label: f.file,
						note: t('app.optionsCount', {
							n: formatCount(f.options, locale),
							count: f.options
						}),
						disabled: !status.openAui,
						onclick: () => status.openAui?.(f)
					}))
				]
			: [])
	]);
</script>

<span class="view-menu">
	<button
		class={[['save', buttonClass], { unsaved: status.unsaved }]}
		aria-label={status.unsaved ? t('app.saveViewUnsaved') : t('app.saveView')}
		{@attach tooltip(() => (status.unsaved ? saveTitle : quietTitle))}
		onclick={() => (status.unsaved && !blocked ? status.save?.() : open())}
	>
		<IconSave
			class="icon"
			aria-hidden="true"
		/>
	</button>
	<button
		bind:this={arrow}
		class={['arrow', buttonClass]}
		aria-label={t('app.viewMenu')}
		aria-haspopup="menu"
		aria-expanded={at !== undefined}
		onclick={open}
	>
		<IconChevronDown
			class="icon"
			aria-hidden="true"
		/>
	</button>
</span>
{#if at}
	<ContextMenu
		x={at.x}
		y={at.y}
		anchor={arrow}
		{items}
		label={t('app.viewMenu')}
		onclose={() => (at = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.view-menu {
			display: inline-flex;
		}
		.save,
		.arrow {
			display: inline-flex;
			align-items: center;
			justify-content: center;
		}
		.save {
			border-start-end-radius: 0;
			border-end-end-radius: 0;
		}
		.arrow {
			border-start-start-radius: 0;
			border-end-start-radius: 0;
			border-inline-start-width: 0;
			padding-inline: 0.125rem;
		}
		.view-menu :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		/* Unsaved: the icon amber and filled, so it reads without its color too. */
		.unsaved :global(.icon) {
			color: var(--color-warn);
			fill: color-mix(in oklab, var(--color-warn) 45%, transparent);
		}
	}
</style>
