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
	import { providePicks } from '../render/picks.svelte.ts';
	import { inBackground, startInBackground } from '../render/in-background';
	import { shadowOf } from '../render/shadow';
	import DocumentSearchBox from '../render/find/DocumentSearchBox.svelte';
	import { DocumentFind } from '../render/find/document-find.svelte.ts';
	import { OpenSearch } from '../render/find/open-search.svelte.ts';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { ViewerDoc } from '../types';
	import IconSearch from '~icons/lucide/search';
	import ExportTool from './ExportTool.svelte';
	import type { ToolbarExports, ToolbarPart, ToolbarTools } from './toolbar';
	import MaximizeButton from '../render/MaximizeButton.svelte';
	import OutlineButton from '../render/diagram/OutlineButton.svelte';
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
		onfinish,
		onlog,
		status,
		whatsNew,
		savesView = false,
		exports,
		tools,
		before
	}: {
		/** Holds what the document's outline button and Maximize need of the host; unset, they are in the document's corner. */
		tools?: ToolbarTools;
		/** Shows the host's own part of the line, before the buttons. */
		before?: ToolbarPart;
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
		/** Writes what is typed in the document, before editing goes off (the viewer's handle, `finishEdit()`). */
		onfinish: () => Promise<boolean>;
		/** Writes what the toolbar does to the host's log, where the host has one (VS Code's Output). */
		onlog?: (message: string) => void;
		/** Holds what the View button shows: the viewer fills it (ViewerHost's `viewStatus`). */
		status: ViewStatus;
	} = $props();

	/** Lists the views of a markdown file: its page has the outline beside it. */
	const MARKDOWN_VIEWS = ['preview', 'structure'] as const;
	/** Says the file shown is markdown, which opens as its page whatever view the reader keeps for the others. */
	let markdown = $state(false);
	let markdownView = $state<DocumentView>('preview');
	/** Takes the kind of the file shown; `anew`, another file than before. */
	export function showsMarkdown(on: boolean, anew: boolean) {
		markdown = on;
		if (anew) markdownView = 'preview';
	}
	const shown = $derived(markdown ? markdownView : view);
	/** Gives the view picked for the file shown. */
	export const viewShown = () => shown;

	/** Runs the search over whichever view shows, its words kept from one to the next. */
	const find = new DocumentFind();
	let bar = $state<HTMLElement>();
	let opener = $state<HTMLButtonElement>();
	const search = new OpenSearch({
		box: () => bar,
		opener: () => opener,
		// Focus on this page, which may be a pane of someone else's, or on nothing and the page is all there is.
		isMine: (bar, focused) =>
			focused
				? (bar.closest('.au-page') ?? document.body).contains(focused)
				: !shadowOf(bar)
	});
	untrack(() => {
		status.find = find;
		status.holdsTools = !!tools;
		status.showPreview = () => {
			if (markdown) markdownView = 'preview';
			else view = 'preview';
		};
	});
	$effect(() => {
		status.searching = search.open;
	});
	function onwindowkey(e: KeyboardEvent) {
		if (!search.asks(e)) return;
		e.preventDefault();
		inBackground(search.show());
	}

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
	providePicks(untrack(() => settings).picks);
	$effect(() => kept.save(VIEW_KEY, view));
	$effect(() =>
		onchange({
			view: shown,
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

<svelte:window onkeydown={onwindowkey} />

<!-- `webview-top-line`, `markdown`: preview-page.css keeps a markdown page's line at the top, with the viewer's
     outline button after it. A markdown file's line reads settings, search, outline. -->
<div
	bind:this={bar}
	class={[
		'top-line webview-top-line',
		{ markdown: markdown && shown === 'preview' }
	]}
>
	{#if before}<before.component {...before.props} />{/if}
	<!-- The search takes the buttons' place while it is open, as a table's does. They stay, hidden: E still works. -->
	<div
		class="buttons"
		hidden={search.open}
	>
		{@render buttons()}
	</div>
	{#if search.open}
		<DocumentSearchBox
			{find}
			{search}
			count={(n) => formatCount(n, settings.formatOrBrowser.locale)}
			class="au-find search"
		/>
	{/if}
</div>

{#snippet buttons()}
	{#if markdown}{@render displaySettings()}{/if}
	<EditToggle
		{mode}
		blocked={shown === 'preview' ? blocked : 'view'}
		class="form-control tool-icon-button top-button"
	/>
	<button
		bind:this={opener}
		class="form-control tool-icon-button top-button"
		onclick={startInBackground(() => search.show())}
		aria-label={t('find.open')}
		{@attach tooltip(() => t('find.openTitle'))}
	>
		<IconSearch aria-hidden="true" />
	</button>
	{#if status.save || status.auiFiles.length}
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
	{#if markdown}
		<ViewPicker
			bind:view={markdownView}
			views={MARKDOWN_VIEWS}
			class="form-control top-button"
		/>
	{:else}
		<ViewPicker
			bind:view
			class="form-control top-button"
		/>
		{@render displaySettings()}
	{/if}
	{#if tools && status.outlined}
		<OutlineButton
			class="form-control tool-icon-button top-button outline-tool"
		/>
	{/if}
	{#if tools && tools.filled !== undefined}
		<MaximizeButton
			maximized={tools.filled}
			onclick={() => tools.fill(!tools.filled)}
			title={t('common.maximize')}
			restoreTitle={t('table.restoreSize')}
			class="form-control tool-icon-button top-button"
		/>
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
			/* Its own width, not the window's, says whether the view picker's names fit. */
			container: view-line / inline-size;
			padding-inline: 0.625rem;
			@media (width >= 48rem) {
				padding-inline: 1rem;
			}
		}
		.buttons:not([hidden]) {
			display: flex;
			align-items: center;
			gap: 0.375rem;
			@media (width >= 40rem) {
				gap: 0.5rem;
			}
		}
		.top-line :global(.outline-tool[aria-pressed='true']) {
			border-color: var(--control-on-border);
			background-color: var(--control-on-background);
			color: var(--control-on-color);
		}
		/* As wide as the line, up to a width to read across, its close button where the buttons end. */
		.top-line > :global(.search) {
			position: relative;
			flex: 0 1 40rem;
			min-width: 0;
		}
		/* What it says and lists lies over the document: the line keeps its height. */
		.top-line > :global(.search > .au-find-box > .under:has(> *)) {
			position: absolute;
			inset: calc(100% + 0.25rem) 0 auto;
			z-index: 40;
			max-height: min(24rem, 60vh);
			padding: 0 0.625rem 0.375rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			background-color: var(--color-surface);
			font-size: var(--text-sm);
			box-shadow: var(--shadow-lg);
		}
		.top-line > :global(.search .au-find-results) {
			margin-top: 0;
			border-top-width: 0;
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
