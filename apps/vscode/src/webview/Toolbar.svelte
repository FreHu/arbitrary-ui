<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import DisplaySettingsMenu from '@arbitrary-ui/viewer/render/DisplaySettingsMenu.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import ViewPicker from '@arbitrary-ui/viewer/render/ViewPicker.svelte';
	import ViewMenu from '@arbitrary-ui/viewer/render/ViewMenu.svelte';
	import type { ViewStatus } from '@arbitrary-ui/viewer/document/view-status.svelte.ts';
	import {
		VIEW_KEY,
		type DocumentView
	} from '@arbitrary-ui/viewer/render/views';
	import type { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import { typingIn } from '@arbitrary-ui/viewer/render/typing';
	import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
	import IconPencil from '~icons/lucide/pencil';
	import IconSearch from '~icons/lucide/search';
	import type { Kept } from './kept';

	/**
	 * Shows the preview's own line above the document: the document's search, how it shows it, and the
	 * reader's display settings. What the reader picks goes to the viewer (`onchange`) and is kept
	 * for the next preview.
	 */
	let {
		view = $bindable(),
		settings,
		kept,
		onchange,
		onsearch,
		status
	}: {
		/** Holds the view it opens in, then the one picked. */
		view: DocumentView;
		/** Is kept in `kept`, as the view is. */
		settings: DisplaySettings;
		kept: Kept;
		onchange: (changes: Partial<ViewerDoc>) => void;
		/** Opens the preview's search (the viewer's handle, `search()`). */
		onsearch: () => void;
		/** Holds what the View button shows: the viewer fills it (ViewerHost's `viewStatus`). */
		status: ViewStatus;
	} = $props();

	/** A markdown file shows as its page only: no outline or structure to pick. */
	let markdown = $state(false);
	export function showsMarkdown(on: boolean) {
		markdown = on;
	}
	const shown = $derived(markdown ? 'preview' : view);

	/** The file shown can be edited in place: a saved CSV, JSON or markdown file. */
	let editable = $state(false);
	/** The reader turned editing on; off again with each file that can't be edited. */
	let editing = $state(false);
	export function canEdit(on: boolean) {
		editable = on;
		if (!on) editing = false;
	}
	$effect(() => onchange({ editing: editable && editing }));

	/** Turns editing on or off on E, where the button shows: not while typing, nor in a menu or a dialog. */
	function onWindowKey(e: KeyboardEvent) {
		if (e.key !== 'e' && e.key !== 'E') return;
		if (!editable || shown !== 'preview' || e.defaultPrevented) return;
		if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || typingIn(e.target))
			return;
		if (e.target instanceof Element && e.target.closest('[role=menu], dialog'))
			return;
		e.preventDefault();
		editing = !editing;
	}

	// Once, as the toolbar mounts: the settings are the same object for its whole life.
	untrack(() => settings).keep();
	$effect(() => kept.save(VIEW_KEY, view));
	$effect(() =>
		onchange({
			view,
			format: settings.formatOrBrowser,
			paging: settings.paging,
			fonts: settings.fonts,
			textSize: settings.textSize,
			missing: settings.missing
		})
	);
</script>

<svelte:window onkeydown={onWindowKey} />

{#snippet displaySettings()}
	<!-- VS Code has the rest: its color theme, fonts and display language, arbitraryUi.theme and
	     arbitraryUi.loadWebMedia, arbitraryUi.saveViewAutomatically. -->
	<DisplaySettingsMenu
		{settings}
		omit={['colorScheme', 'theme', 'fonts', 'language', 'webMedia']}
		class="form-control tool-icon-button top-button"
	/>
{/snippet}

<!-- `webview-top-line`, `markdown`: webview.css keeps a markdown file's line at the top, beside its contents, with the
     viewer's outline button after it. A markdown file's line reads settings, search, outline. -->
<div
	class="top-line webview-top-line"
	class:markdown
>
	{#if markdown}{@render displaySettings()}{/if}
	{#if editable && shown === 'preview'}
		<button
			class="form-control tool-icon-button top-button edit-values"
			class:active={editing}
			onclick={() => (editing = !editing)}
			aria-label={t('document.edit')}
			aria-pressed={editing}
			use:tooltip={t('document.editTitle')}
		>
			<IconPencil aria-hidden="true" />
		</button>
	{/if}
	<!-- The outline has its own find box, the structure nothing to search. -->
	{#if shown === 'preview'}
		<button
			class="form-control tool-icon-button top-button"
			onclick={onsearch}
			aria-label={t('find.open')}
			use:tooltip={t('find.openTitle')}
		>
			<IconSearch aria-hidden="true" />
		</button>
	{/if}
	{#if shown === 'preview' && (status.save || status.auiFiles.length)}
		<ViewMenu
			{status}
			locale={settings.formatOrBrowser.locale}
			class="form-control tool-icon-button top-button"
		/>
	{/if}
	{#if !markdown}
		<ViewPicker
			bind:view
			class="form-control top-button"
		/>
		{@render displaySettings()}
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* Spaced as the web app's header; the sides as the preview's padding below, so the last
		   button ends where the content does. It stays at the top as the document scrolls under it,
		   on VS Code's editor background, which the page shows. */
		.top-line {
			position: sticky;
			top: 0;
			z-index: 3;
			display: flex;
			height: var(--toolbar-height);
			background-color: var(--vscode-editor-background, var(--color-canvas));
			align-items: center;
			justify-content: flex-end;
			gap: 0.375rem;
			padding-inline: 0.625rem;
			@media (width >= 40rem) {
				gap: 0.5rem;
			}
			@media (width >= 48rem) {
				padding-inline: 1rem;
			}
		}
		/* Editing is on: the button stays lit, as a pressed one. */
		.top-line :global(.top-button.active) {
			color: var(--color-accent);
			background-color: var(--color-subtle);
		}
		/* One height for the select and the icon buttons: the select's box, not the browser's. */
		.top-line :global(.top-button) {
			box-sizing: border-box;
			height: 1.625rem;
			font-weight: 500;
			color: var(--color-ink-soft);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
	}
</style>
