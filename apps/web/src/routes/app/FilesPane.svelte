<script lang="ts">
	/**
	 * Shows the Files pane: the folder being browsed (the home page, the examples, a folder opened) as
	 * a table or icons of its files, with why something in it failed and what is still being listed
	 * over it. A file opened from it becomes the document, in the preview; the folder stays here.
	 * What the reader changes in its table (a sort, a group) is kept for that folder in this browser.
	 */
	import type { Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { chordText } from '@arbitrary-ui/viewer/render/key-list';
	import { parseAui } from '@arbitrary-ui/core/infer/aui';
	import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
	import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
	import type { Reveal } from '@arbitrary-ui/viewer/render/context';
	import type { DocumentFind } from '@arbitrary-ui/viewer/render/find/document-find.svelte.ts';
	import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
	import type { OpenLink } from '@arbitrary-ui/viewer/render/links';
	import Banner from './Banner.svelte';
	import FolderTools from './FolderTools.svelte';
	import HeaderName from './HeaderName.svelte';
	import RestoringBanner from './RestoringBanner.svelte';
	import type { Folders } from './folders.svelte.ts';
	import { HOME_FOLDER } from './folder-view';
	import { isHomeTile } from './home';
	import { installTip } from '#web/install-tip.svelte.ts';

	let {
		folders,
		settings,
		reveal,
		find,
		ownPath,
		onkeydown,
		openLink,
		toolsAbove = false,
		homeNotice,
		notice
	}: {
		folders: Folders;
		/** Shows the folder's path over the table: the top bar names the document open beside it. */
		ownPath: boolean;
		/** Holds how the document shows: the table takes its number format, paging and theme. */
		settings: ViewerSettings;
		/** Holds what to bring into view: the match the status bar's find went to. */
		reveal?: Reveal;
		/** Holds the status bar's find over the folder: the table marks its words. */
		find?: DocumentFind;
		/** Takes the keys the table leaves: Backspace goes up a folder. */
		onkeydown: (e: KeyboardEvent) => void;
		/** Opens a file a link in the listing names, from the folder on show. */
		openLink: OpenLink;
		/**
		 * Says the panel's strip above shows the folder's tools (how it shows, New file): the table's
		 * toolbar then keeps only its own, and none of Table, Cards and Code.
		 */
		toolsAbove?: boolean;
		/** Shows on Home, over its tiles: the last file offered again. */
		homeNotice?: Snippet;
		/** Shows over any folder: the files just opened that couldn't be read. */
		notice?: Snippet;
	} = $props();

	// The listing names files and folders by ids of the app's own: two folders of one name show
	// alike, as two tiles.
	const format = $derived({ ...settings.format, namesAlone: true });
	const listing = $derived(folders.listing);
	const onShow = $derived(folders.onShow);
	/**
	 * Picks the table toolbar's host tools: none on the home page (its tiles have none), nothing where
	 * the strip above has the folder's tools, else those tools.
	 */
	const tableTools = $derived.by(() => {
		if (onShow?.id === HOME_FOLDER) return undefined;
		return toolsAbove ? noTools : folderTools;
	});
	const auiOptions = $derived(parseAui(listing?.auiOptions ?? '{}').auiOptions);
	/** Names the open document's row as the table keys it, by its place in the listing: the table marks it. */
	const openRow = $derived.by(() => {
		const at = listing?.rows.findIndex((r) => r.key === folders.openKey) ?? -1;
		return at < 0 ? undefined : String(at);
	});

	/** Holds what the reader changed in the table, kept once they stop for a moment. */
	let edits = $state.raw<AuiEdit[]>([]);
	$effect(() => {
		const now = edits;
		if (!now.length) return;
		const id = setTimeout(() => folders.keepEdits(now), 300);
		return () => clearTimeout(id);
	});
</script>

{#snippet noTools()}{/snippet}
{#snippet folderTools()}
	<FolderTools {folders} />
{/snippet}

<!-- On the document's path, the top bar marks where Files is: a path here would repeat it. -->
{#if ownPath && folders.trail.length && !folders.onDocTrail}
	<div class="files-path">
		<HeaderName
			{folders}
			trail={folders.trail}
		/>
	</div>
{/if}
{@render notice?.()}
{#if folders.failure}
	<Banner tone="warn">{folders.failure}</Banner>
{/if}
{#if folders.onShow?.id === HOME_FOLDER}
	{@render homeNotice?.()}
{/if}
{#if !onShow && folders.awaited}
	<RestoringBanner folder={{ name: folders.awaited, seen: 0 }} />
{/if}
{#each folders.notices as notice (notice)}
	<Banner tone="note">{notice}</Banner>
{/each}
<!-- A size container, so a table can fill the pane's height (cqh) and scroll inside it. -->
<!-- Backspace comes from what has focus inside: a row. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class={[
		'preview-scroll',
		{
			home: onShow?.id === HOME_FOLDER,
			listing: !!onShow && onShow.id !== HOME_FOLDER
		}
	]}
	{onkeydown}
>
	{#if listing && onShow}
		<!-- A row's name opens by its commands (Enter, a click, Ctrl and Shift held or not); a click they
		     don't take stops here, so the browser never opens the relative link in a new tab. -->
		<Preview
			value={listing.rows}
			name={folders.trail.at(-1)?.name ?? t('common.files')}
			maximizable={false}
			{auiOptions}
			actionTiles={onShow.id === HOME_FOLDER ? isHomeTile : undefined}
			{tableTools}
			dataTools={false}
			{openRow}
			treeOpen
			onviewedits={(e) => (edits = e)}
			{openLink}
			rowCommands={folders.rowCommands}
			pickedCommands={folders.pickedCommands}
			groupCommands={folders.groupCommands}
			{format}
			paging={settings.paging}
			theme={settings.theme}
			{reveal}
			{find}
			ownSearch={false}
			localFile={(path) => folders.inShownFolder(onShow, path)}
			class={onShow.id === HOME_FOLDER ? undefined : 'preview-fill fills'}
		/>
		{#if onShow.id === HOME_FOLDER}
			<!-- Ways in that nothing else on the page shows: in the background, read once and passed over. -->
			<ul class="tips">
				<li class="by-mouse">{t('app.homeTipDrop')}</li>
				<li class="by-mouse">
					{t('app.homeTipPaste', { key: chordText('Ctrl+V') })}
				</li>
				{const install = $derived(installTip())}
				{#if install}<li>{t(install)}</li>{/if}
			</ul>
		{/if}
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* The home page's tips: centered in the room the tiles leave, muted, in the background. */
		.home {
			display: flex;
			flex-direction: column;
		}
		.tips {
			flex: 1;
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 0.5rem;
			margin: 0;
			padding: 1rem;
			list-style: none;
			text-align: center;
			color: var(--color-muted);
		}
		/* Dropping and Ctrl+V: not on a touch screen, whose ways in are the tiles. */
		.by-mouse {
			@media (pointer: coarse) {
				display: none;
			}
		}
		/* A folder's table is the pane's whole content: edge to edge, no frame of its own, the room going
		   to the files. Only its toolbar keeps a little, so its buttons don't touch the edge. */
		/* A folder's table runs edge to edge as any lone table does (Preview's `fills`). Beyond that, its
		   tree steps in less than a data tree (short names, a narrow room), and it is as wide as the
		   pane, its scrollbar at the pane's edge rather than where its names end. */
		.preview-scroll.listing {
			--tree-step: 0.75rem;
			:global(.au-table-block .sized-to-table),
			:global(.au-table-block .au-table) {
				width: 100%;
				max-width: none;
			}
		}
		/* The folder's path, over its table while the top bar names the document beside it. */
		.files-path {
			flex-shrink: 0;
			padding: 0.375rem 0.625rem;
			border-bottom: 1px solid var(--color-line);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
	}
</style>
