<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import DisplaySettingsMenu from '../render/DisplaySettingsMenu.svelte';
	import { tooltip } from '../render/tooltip.svelte.ts';
	import ViewPicker from '../render/ViewPicker.svelte';
	import ViewMenu from '../render/ViewMenu.svelte';
	import type { ViewStatus } from '../document/view-status.svelte.ts';
	import { VIEW_KEY, type DocumentView } from '../render/views';
	import type { DisplaySettings, SettingsStore } from '../settings.svelte.ts';
	import EditToggle from '../render/EditToggle.svelte';
	import { EditMode, type NotEditable } from '../render/edit-mode.svelte.ts';
	import { inBackground } from '../render/in-background';
	import type { ViewerDoc } from '../types';
	import IconSearch from '~icons/lucide/search';
	import ExportTool from './ExportTool.svelte';
	import type { ToolbarExports } from './toolbar';
	import WhatsNewField from '../changelog/WhatsNewField.svelte';
	import type { WhatsNew } from '../changelog/whats-new.svelte.ts';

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
		onfinish,
		onlog,
		status,
		whatsNew,
		savesView = false,
		exports
	}: {
		/** Offers Export, with what it takes from the host. */
		exports?: ToolbarExports;
		/** Offers **Save view changes automatically**, and hands it to the viewer. */
		savesView?: boolean;
		/** Offers What's new's setting among the display settings, where the host has no settings page of its own (Orca). */
		whatsNew?: WhatsNew;
		/** Holds the view it opens in, then the one picked. */
		view: DocumentView;
		/** Is kept in `kept`, as the view is. */
		settings: DisplaySettings;
		kept: SettingsStore;
		onchange: (changes: Partial<ViewerDoc>) => void;
		/** Opens the preview's search (the viewer's handle, `search()`). */
		onsearch: () => void;
		/** Writes what is typed in the document, before editing goes off (the viewer's handle, `finishEdit()`). */
		onfinish: () => Promise<boolean>;
		/** Writes what the toolbar does to the host's log, where the host has one (VS Code's Output). */
		onlog?: (message: string) => void;
		/** Holds what the View button shows: the viewer fills it (ViewerHost's `viewStatus`). */
		status: ViewStatus;
	} = $props();

	/** A markdown file shows as its page only: no outline or structure to pick. */
	let markdown = $state(false);
	export function showsMarkdown(on: boolean) {
		markdown = on;
	}
	const shown = $derived(markdown ? 'preview' : view);

	/** Says why the document shown can't be changed in place, as the viewer tells it (canEdit). */
	let blocked = $state<NotEditable | undefined>('file');
	export function canEdit(on: boolean, why: NotEditable = 'file') {
		blocked = on ? undefined : why;
	}
	const mode = new EditMode(
		untrack(() => kept),
		() => onfinish()
	);
	/** Takes on the mode kept now, after another preview changed it. */
	export const readMode = () => inBackground(mode.reload());
	$effect(() => {
		onlog?.(`editing ${mode.on ? 'on' : 'off'}`);
		onchange({ editing: mode.on });
	});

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
			pageWidth: settings.pageWidth,
			missing: settings.missing,
			// Left out where the host has its own: it would override that one.
			...(savesView && { savesView: settings.savesView })
		})
	);
</script>

{#snippet displaySettings()}
	<!-- VS Code has the rest: its color theme, fonts and display language, arbitraryUi.theme and
	     arbitraryUi.loadWebMedia, arbitraryUi.saveViewAutomatically. -->
	<DisplaySettingsMenu
		{settings}
		{savesView}
		omit={['colorScheme', 'theme', 'fonts', 'language', 'webMedia']}
		class="form-control tool-icon-button top-button"
	>
		{#snippet hostSettings()}
			<!-- Orca has no settings of its own for a plugin: What's new's sits here. VS Code's is arbitraryUi.whatsNew. -->
			{#if whatsNew}
				<WhatsNewField bind:after={whatsNew.after} />
			{/if}
		{/snippet}
	</DisplaySettingsMenu>
{/snippet}

<!-- `webview-top-line`, `markdown`: preview-page.css keeps a markdown file's line at the top, with the viewer's
     outline button after it. A markdown file's line reads settings, search, outline. -->
<div class={['top-line webview-top-line', { markdown }]}>
	<div class="buttons">
		{@render buttons()}
	</div>
</div>

{#snippet buttons()}
	{#if markdown}{@render displaySettings()}{/if}
	{#if shown === 'preview'}
		<EditToggle
			{mode}
			{blocked}
			class="form-control tool-icon-button top-button"
		/>
	{/if}
	<!-- The outline has its own find box, the structure nothing to search. -->
	{#if shown === 'preview'}
		<button
			class="form-control tool-icon-button top-button"
			onclick={onsearch}
			aria-label={t('find.open')}
			{@attach tooltip(() => t('find.openTitle'))}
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
	{#if exports}
		<ExportTool
			{status}
			{exports}
			{kept}
			compact={markdown}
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
{/snippet}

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
			padding-inline: 0.625rem;
			@media (width >= 48rem) {
				padding-inline: 1rem;
			}
		}
		.buttons {
			display: flex;
			align-items: center;
			gap: 0.375rem;
			@media (width >= 40rem) {
				gap: 0.5rem;
			}
		}
		/* One height for the select and the icon buttons: the select's box, not the browser's. */
		.top-line :global(.top-button) {
			box-sizing: border-box;
			height: 1.625rem;
			font-weight: var(--weight-medium);
			color: var(--color-ink-soft);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
	}
</style>
