<script lang="ts">
	import { tick } from 'svelte';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconSave from '~icons/lucide/save';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { FORMATS } from '../locales';
	import type { ViewStatus } from '../document/view-status.svelte';
	import ContextMenu from './ContextMenu.svelte';
	import { belowEnd } from './floating';
	import { formatName, formatRows, isSameFormat } from './format-list';
	import FormatPicker from './FormatPicker.svelte';
	import { inBackground } from './in-background';
	import type { MenuItem } from './menu';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Offers the view's button, for a host with a line of its own above the viewer: Save view, its
	 * icon amber and filled while what the reader changed in the view isn't saved; beside it, a menu
	 * with Save view, Always save and Discard, the document's heading, which a document without one has
	 * nowhere else to get, the locale the file is written in, and the aui files the options come from.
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
	let at = $state<ReturnType<typeof belowEnd>>();
	let arrow = $state<HTMLButtonElement>();
	/** Holds where the picker of the file's format opens; undefined while it's closed. */
	let pickingAt = $state<ReturnType<typeof belowEnd>>();
	function open() {
		if (pickingAt) pickingAt = undefined;
		else at = at ? undefined : belowEnd(arrow!);
	}
	/** Opens the picker in the menu's place, once that is closed and has given the keyboard back to its button. */
	const pickFormat = () =>
		inBackground(tick().then(() => (pickingAt = belowEnd(arrow!))));
	/** Names the format the file is stated in; undefined where it is worked out. */
	const stated = $derived.by(() => {
		const current = status.fileLocale?.current;
		if (!current) return undefined;
		const row = formatRows([...new Set([...FORMATS, current])]).find((r) =>
			isSameFormat(r.tag, current)
		);
		return row && formatName(row);
	});

	const blocked = $derived(
		status.invalid || status.nowhere !== undefined || !status.save
	);
	/** Says where Save view writes, that it asks which file first, or why it can't. */
	const saveTitle = $derived.by(() => {
		if (status.invalid)
			return t('app.saveViewInvalid', { file: status.file ?? '' });
		if (status.nowhere) return status.nowhere;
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
		...(status.nowhere ? [{ hint: status.nowhere }] : []),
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
		...(status.fileLocale
			? [{ label: t('app.fileLocale'), note: stated, onclick: pickFormat }]
			: []),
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

<span class="split-button">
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
		class={buttonClass}
		aria-label={t('app.viewMenu')}
		aria-haspopup="menu"
		aria-expanded={at !== undefined || pickingAt !== undefined}
		onclick={open}
	>
		<IconChevronDown aria-hidden="true" />
	</button>
</span>
{#if at}
	<ContextMenu
		{...at}
		anchor={arrow}
		{items}
		label={t('app.viewMenu')}
		onclose={() => (at = undefined)}
	/>
{/if}
{#if pickingAt && status.fileLocale}
	{const file = $derived(status.fileLocale)}
	<FormatPicker
		{...pickingAt}
		anchor={arrow}
		label={t('app.fileLocale')}
		none={t('app.fileLocaleGuessed')}
		formats={FORMATS}
		current={file.current}
		onpick={file.set}
		onclose={() => (pickingAt = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.save {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			& :global(.icon) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		/* Unsaved: the icon amber and filled, so it reads without its color too. */
		.unsaved :global(.icon) {
			color: var(--color-warn);
			fill: color-mix(in oklab, var(--color-warn) 45%, transparent);
		}
	}
</style>
