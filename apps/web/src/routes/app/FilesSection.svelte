<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import {
		inBackground,
		startInBackground
	} from '@arbitrary-ui/viewer/render/in-background';
	// The reader's own files and folders, at the top of the sidebar.
	import IconFileJson from '~icons/lucide/file-json';
	import IconFolder from '~icons/lucide/folder';
	import IconFolderPlus from '~icons/lucide/folder-plus';
	import IconFiles from '~icons/lucide/files';
	import IconX from '~icons/lucide/x';
	import {
		supported,
		type Current,
		type Opened,
		type Workspace
	} from '#web/workspace/workspace.svelte.ts';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { changeFailed, confirmRemove } from './file-actions';
	import { loadJson, recordOf, save } from '@arbitrary-ui/core/input/storage';
	import { baseName } from '@arbitrary-ui/core/input/file-name';
	import ContextMenu from '@arbitrary-ui/viewer/render/ContextMenu.svelte';
	import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
	import { badName, type FolderFile } from '#web/workspace/folder.ts';
	import {
		fileTree,
		holds,
		searchFiles,
		type DirNode
	} from '#web/workspace/tree.ts';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import SidebarSection from './SidebarSection.svelte';
	import { togetherIn, type FileType } from '@arbitrary-ui/core/plugins';
	import { iconFor } from '@arbitrary-ui/viewer/plugins';

	let {
		ws,
		onopenfiles,
		oncompare,
		onopen,
		ontogether,
		onfolder,
		folder
	}: {
		ws: Workspace;
		/** Opens files once, read and not remembered: for browsers that can't keep them. */
		onopenfiles: () => void;
		/** Several files picked together, to compare side by side. */
		oncompare: (at: Current[]) => void;
		onopen: (at: Current) => void;
		/** Opens a folder's files of a type as one (`dir` under the opened one, '' for itself): a playlist of its songs. */
		ontogether: (id: string, dir: string, type: FileType) => void;
		/** Shows a folder's files in the preview (`dir` under the opened one, '' for itself). */
		onfolder?: (id: string, dir: string) => void;
		/** The folder the preview shows, marked as the file on show is. */
		folder?: { id: string; dir: string };
	} = $props();

	const isCurrent = (id: string, path?: string) =>
		ws.current?.id === id && ws.current.path === path;
	const isShown = (id: string, dir: string) =>
		folder?.id === id && folder.dir === dir;
	/** A folder's click shows its files in the preview, opened; on show already, it opens or shuts. */
	function pickFolder(id: string, dir: string) {
		if (!onfolder || isShown(id, dir)) toggle(id, dir);
		// Kept open by the reader's toggle: it opened only around the file on show, which goes.
		else toggled = { ...toggled, [dir ? `${id}/${dir}` : id]: true };
		onfolder?.(id, dir);
	}

	/** An entry's tooltip: its name, or why it can't be read and that a click tries again. */
	function entryTitle({ entry: { name }, access, failed }: Opened) {
		if (failed) return t('sidebar.listFailedTitle', { name, reason: failed });
		return access === 'granted' ? name : t('sidebar.reconnectTitle', { name });
	}

	async function open(at: Current) {
		const o = ws.opened.find((x) => x.entry.id === at.id);
		if (
			(o?.access !== 'granted' || o.failed)
			&& (await ws.reconnect(at.id)) !== 'granted'
		)
			return;
		// A folder just reconnected: open its first file.
		const files = ws.opened.find((x) => x.entry.id === at.id)?.files;
		onopen(
			o?.entry.kind === 'folder' && !at.path
				? { ...at, path: files?.[0]?.path }
				: at
		);
	}

	const OPEN_KEY = 'arbitrary-ui:files-open';
	/**
	 * Folders and subfolders opened or closed by the reader, by `id` or `id/subfolder`. Otherwise
	 * an opened folder shows, and a subfolder only when it holds the file on show.
	 */
	let toggled = $state<Record<string, boolean>>(
		loadJson(
			OPEN_KEY,
			recordOf((v) => typeof v === 'boolean'),
			{}
		)
	);
	$effect(() => save(OPEN_KEY, JSON.stringify(toggled)));
	const isOpen = (id: string, dir = '') =>
		toggled[dir ? `${id}/${dir}` : id]
		?? (!dir || (ws.current?.id === id && holds(dir, ws.current.path)));
	const toggle = (id: string, dir = '') =>
		(toggled = { ...toggled, [dir ? `${id}/${dir}` : id]: !isOpen(id, dir) });

	/** Searches the file paths of every opened folder, at any depth. */
	let query = $state('');
	const searching = $derived(!!query.trim());
	const anyFiles = $derived(ws.opened.some((o) => o.files?.length));
	/** While searching, only what matches: a folder by its files, anything else by its name. */
	const matches = (o: Opened) =>
		!searching
		|| searchFiles<{ path: string }>(o.files ?? [{ path: o.entry.name }], query)
			.length > 0;

	/**
	 * A name being typed: a file or folder's new one (`rename`, `path` is what's renamed), or a new
	 * file's or folder's (`path` is the folder it goes in).
	 */
	let editing = $state<{
		id: string;
		path: string;
		mode: 'rename' | 'file' | 'folder';
		value: string;
		error?: string;
	}>();
	/** Why the last change to a folder failed, shown above the tree. */
	let failure = $state<string>();
	let menu = $state<{ x: number; y: number; items: MenuItem[] }>();

	const reason = changeFailed;

	function startEditing(
		id: string,
		path: string,
		mode: 'rename' | 'file' | 'folder'
	) {
		failure = undefined;
		if (mode !== 'rename') {
			// The folder it goes in opens, to show the field.
			if (!isOpen(id)) toggle(id);
			if (path && !isOpen(id, path)) toggle(id, path);
		}
		editing = {
			id,
			path,
			mode,
			value: mode === 'rename' ? baseName(path) : ''
		};
	}

	let committing = false;
	async function commitName() {
		const e = editing;
		if (!e || committing) return;
		const name = e.value.trim();
		if (!name || (e.mode === 'rename' && name === baseName(e.path))) {
			editing = undefined;
			return;
		}
		if (badName(name)) {
			e.error = t('sidebar.nameInvalid');
			return;
		}
		committing = true;
		try {
			const done =
				e.mode === 'rename'
					? await ws.rename(e.id, e.path, name)
					: await ws.create(e.id, e.path, name, e.mode);
			if (done === 'taken') {
				e.error = t('sidebar.nameTaken', { name });
				return;
			}
			editing = undefined;
			if (done && e.mode === 'file')
				inBackground(open({ id: e.id, path: done }));
		} catch (err) {
			e.error = reason(err);
		} finally {
			committing = false;
		}
	}

	/** Selects a file's name up to its extension, as file managers do. */
	function selectStem(input: HTMLInputElement) {
		input.focus();
		const dot = input.value.indexOf('.', 1);
		input.setSelectionRange(0, dot > 0 ? dot : input.value.length);
	}

	async function duplicate(id: string, path: string) {
		failure = undefined;
		try {
			await ws.duplicate(id, path);
		} catch (err) {
			failure = reason(err);
		}
	}

	async function remove(id: string, path: string, kind: 'file' | 'folder') {
		failure = undefined;
		if (!(await confirmRemove(ws, id, path, kind))) return;
		try {
			await ws.remove(id, path);
		} catch (err) {
			failure = reason(err);
		}
	}

	/** The actions on a file in a folder, or on a folder (`root` for the opened one itself). */
	function itemsFor(
		id: string,
		path: string,
		kind: 'file' | 'folder',
		root = false
	): MenuItem[] {
		const items: MenuItem[] = [];
		if (kind === 'folder')
			items.push(
				{
					label: t('sidebar.newFile'),
					onclick: () => startEditing(id, path, 'file')
				},
				{
					label: t('sidebar.newFolder'),
					onclick: () => startEditing(id, path, 'folder')
				}
			);
		if (root) return items;
		if (kind === 'folder') items.push({ separator: true });
		items.push({
			label: t('sidebar.rename'),
			onclick: () => startEditing(id, path, 'rename')
		});
		if (kind === 'file')
			items.push({
				label: t('sidebar.duplicate'),
				onclick: () => inBackground(duplicate(id, path))
			});
		items.push(
			{ separator: true },
			{
				label: t('sidebar.delete'),
				onclick: () => inBackground(remove(id, path, kind))
			}
		);
		return items;
	}

	function openMenu(e: MouseEvent, items: MenuItem[]) {
		e.preventDefault();
		// From the keyboard's menu key there's no pointer: under the item instead.
		const at =
			e.clientX || e.clientY
				? { x: e.clientX, y: e.clientY }
				: (() => {
						const r = (e.currentTarget as Element).getBoundingClientRect();
						return { x: r.left + 8, y: r.bottom };
					})();
		menu = { ...at, items };
	}

	/** F2 renames, Delete deletes, as in file managers. */
	function onItemKey(
		e: KeyboardEvent,
		id: string,
		path: string,
		kind: 'file' | 'folder'
	) {
		if (e.key === 'F2') startEditing(id, path, 'rename');
		else if (e.key === 'Delete') inBackground(remove(id, path, kind));
		else return;
		e.preventDefault();
	}
</script>

{#snippet nameField(label: string)}
	{#if editing}
		<div class="name-field">
			<input
				bind:value={editing.value}
				{@attach selectStem}
				onkeydown={(e) => {
					// An input method's Enter commits its candidate; it is not the name's Enter.
					if (e.isComposing || e.keyCode === 229) return;
					if (e.key === 'Enter') inBackground(commitName());
					else if (e.key === 'Escape') editing = undefined;
					else return;
					e.preventDefault();
				}}
				oninput={() => editing && (editing.error = undefined)}
				onblur={() => inBackground(commitName())}
				aria-label={label}
				aria-invalid={!!editing.error}
				spellcheck="false"
				class="form-control name-input"
			/>
			{#if editing.error}
				<p
					role="alert"
					class="name-error"
				>
					{editing.error}
				</p>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet newField(id: string, dir: string)}
	{#if editing && editing.id === id && editing.path === dir && editing.mode !== 'rename'}
		<li>
			{@render nameField(
				t(
					editing.mode === 'file'
						? 'sidebar.newFileName'
						: 'sidebar.newFolderName'
				)
			)}
		</li>
	{/if}
{/snippet}

{#snippet fileButton(id: string, f: FolderFile, text: string)}
	{#if editing?.mode === 'rename' && editing.id === id && editing.path === f.path}
		{@render nameField(t('sidebar.renameTo', { name: f.name }))}
	{:else}
		<button
			class="side-item"
			class:on={isCurrent(id, f.path)}
			aria-current={isCurrent(id, f.path) ? 'true' : undefined}
			use:tooltip={f.path}
			onclick={() => inBackground(open({ id, path: f.path }))}
			oncontextmenu={(e) => openMenu(e, itemsFor(id, f.path, 'file'))}
			onkeydown={(e) => onItemKey(e, id, f.path, 'file')}
		>
			<span class="name">{text}</span>
		</button>
	{/if}
{/snippet}

{#snippet togetherButtons(
	id: string,
	dir: string,
	name: string,
	files: FolderFile[]
)}
	{#each togetherIn(files, dir) as { type } (type)}
		{@const together = type.together!}
		{@const Icon = iconFor(together.icon) ?? IconFiles}
		<button
			class="icon-button tool on-hover"
			use:tooltip={together.title()}
			onclick={() => ontogether(id, dir, type)}
		>
			<Icon aria-hidden="true" />
			<span class="sr-only">{together.label(name)}</span>
		</button>
	{/each}
{/snippet}

{#snippet subfolders(
	id: string,
	node: DirNode<FolderFile>,
	files: FolderFile[]
)}
	<ul class="side-children">
		{@render newField(id, node.path)}
		{#each node.dirs as d (d.path)}
			{@const shown = isOpen(id, d.path)}
			<li>
				{#if editing?.mode === 'rename' && editing.id === id && editing.path === d.path}
					{@render nameField(t('sidebar.renameTo', { name: d.name }))}
				{:else}
					<div class="row">
						<button
							class="side-item"
							class:on={isShown(id, d.path)}
							aria-expanded={shown}
							use:tooltip={d.path}
							onclick={() => pickFolder(id, d.path)}
							oncontextmenu={(e) => openMenu(e, itemsFor(id, d.path, 'folder'))}
							onkeydown={(e) => onItemKey(e, id, d.path, 'folder')}
						>
							<IconChevronRight
								class="chevron arrow {shown ? 'open' : ''}"
								aria-hidden="true"
							/>
							<IconFolder
								class="kind"
								aria-hidden="true"
							/>
							<span class="name">{d.name}</span>
						</button>
						{@render togetherButtons(id, d.path, d.name, files)}
					</div>
				{/if}
				{#if shown}{@render subfolders(id, d, files)}{/if}
			</li>
		{/each}
		{#each node.files as f (f.path)}
			<li>{@render fileButton(id, f, f.name)}</li>
		{/each}
	</ul>
{/snippet}

<SidebarSection
	id="files"
	title={t('sidebar.files')}
>
	{#snippet actions()}
		<!-- Where the browser lets the page keep files, they stay listed; elsewhere they're read once. -->
		<button
			class="open-files small-label"
			use:tooltip={t(
				supported() ? 'sidebar.openFilesTitle' : 'app.openFilesTitle'
			)}
			onclick={startInBackground(async () => {
				if (!supported()) return onopenfiles();
				const picked = await ws.pickFiles();
				if (picked.length > 1) oncompare(picked);
				else if (picked[0]) onopen(picked[0]);
			})}
		>
			{t('app.openFiles')}
		</button>
		{#if supported()}
			<span class="tools">
				<button
					class="icon-button tool"
					use:tooltip={t('sidebar.openFolderTitle')}
					onclick={startInBackground(async () => {
						const o = await ws.pickFolder();
						const path = o?.files?.[0]?.path;
						if (o && path) onopen({ id: o.entry.id, path });
					})}
				>
					<IconFolderPlus aria-hidden="true" />
					<span class="sr-only">{t('sidebar.openFolder')}</span>
				</button>
			</span>
		{/if}
	{/snippet}
	{#if !supported()}
		<p class="note">{t('sidebar.unsupported')}</p>
	{:else if ws.loading}
		<p class="note au-loading">
			<span
				class="au-spinner"
				aria-hidden="true"
			></span>
			{t('app.restoring')}
		</p>
	{:else if !ws.opened.length}
		<p class="note">{t('sidebar.noneOpened')}</p>
	{/if}
	{#if anyFiles}
		<input
			type="search"
			bind:value={query}
			onkeydown={(e) => {
				if (e.key === 'Escape') query = '';
			}}
			placeholder={t('sidebar.searchFiles')}
			aria-label={t('sidebar.searchFiles')}
			class="form-control search"
		/>
	{/if}
	<ul class="au-files">
		{#each ws.opened as o (o.entry.id)}
			{@const { id, kind, name } = o.entry}
			{@const found =
				searching && o.files ? searchFiles(o.files, query) : undefined}
			{@const shown = searching || isOpen(id)}
			{@const ready = o.access === 'granted' && !o.failed}
			{#if matches(o)}
				<li>
					<div class="row">
						<button
							class="side-item"
							class:on={kind === 'file' ? isCurrent(id) : isShown(id, '')}
							class:faded={!ready}
							use:tooltip={entryTitle(o)}
							aria-expanded={kind === 'folder' && ready ? shown : undefined}
							onclick={() =>
								kind === 'folder' && ready
									? pickFolder(id, '')
									: inBackground(open({ id }))}
							oncontextmenu={kind === 'folder' && ready
								? (e) => openMenu(e, itemsFor(id, '', 'folder', true))
								: undefined}
						>
							{#if kind === 'folder'}
								<IconChevronRight
									class="chevron arrow {shown && ready ? 'open' : ''}"
									aria-hidden="true"
								/>
								<IconFolder
									class="kind"
									aria-hidden="true"
								/>
							{:else}
								<IconFileJson
									class="kind"
									aria-hidden="true"
								/>
							{/if}
							<span class="name">{name}</span>
							{#if !ready}
								<!-- Darker on the hover tint, where the muted grey falls under 4.5:1. -->
								<span class="reconnect">
									{t('sidebar.reconnect')}
								</span>
							{/if}
						</button>
						{#if o.files && o.access === 'granted'}
							{@render togetherButtons(id, '', name, o.files)}
						{/if}
						<button
							class="icon-button tool on-hover"
							use:tooltip={t('sidebar.forgetTitle', { name })}
							onclick={() => inBackground(ws.forget(id))}
						>
							<IconX aria-hidden="true" />
							<span class="sr-only">{t('sidebar.forget', { name })}</span>
						</button>
					</div>
					{#if found}
						<ul class="side-children">
							{#each found as f (f.path)}
								<li>{@render fileButton(id, f, f.path)}</li>
							{/each}
						</ul>
					{:else if o.files && shown}
						{#if o.unlisted?.length}
							<p class="note">
								{t('sidebar.unlisted', {
									names: o.unlisted.map((u) => u.name).join(', ')
								})}
							</p>
						{/if}
						{#if o.files.length || o.emptyDirs?.length || editing?.id === id}
							{@render subfolders(id, fileTree(o.files, o.emptyDirs), o.files)}
						{:else}
							<p class="note empty">
								{t('sidebar.noDataFiles')}
							</p>
						{/if}
					{/if}
				</li>
			{/if}
		{/each}
	</ul>
	{#if searching && !ws.opened.some(matches)}
		<p class="note">{t('sidebar.noMatchingFiles')}</p>
	{/if}
	{#if failure}
		<p
			role="alert"
			class="failure"
		>
			{failure}
		</p>
	{/if}
</SidebarSection>

{#if menu}
	<ContextMenu
		x={menu.x}
		y={menu.y}
		items={menu.items}
		onclose={() => (menu = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.name-field {
			padding: 0.125rem 0.25rem;
		}
		.name-input {
			width: 100%;
			padding: 0.125rem 0.375rem;
			border-color: var(--color-accent-solid);
			border-radius: var(--radius-sm);
			outline: none;
		}
		.name-error {
			padding: 0.125rem 0.25rem 0;
			font-size: 11px;
			color: var(--color-bad);
		}
		.name,
		.open-files {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.row {
			display: flex;
			align-items: center;
			& :global(.arrow) {
				width: 0.75rem;
				height: 0.75rem;
				color: var(--color-muted);
			}
			& :global(.kind) {
				width: 0.875rem;
				height: 0.875rem;
				flex-shrink: 0;
			}
		}
		.faded {
			opacity: 0.6;
		}
		.reconnect {
			margin-left: auto;
			flex-shrink: 0;
			font-size: 10px;
			color: var(--color-muted);
		}
		.tool {
			padding: 0.125rem;
			& :global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		/* A row's own actions show while the pointer is over it or the keyboard is on them. */
		.on-hover {
			visibility: hidden;
			&:focus-visible {
				visibility: visible;
			}
		}
		@media (hover: hover) {
			.row:hover .on-hover {
				visibility: visible;
			}
			/* Darker on the hover tint, where the muted grey falls under 4.5:1. */
			.row:hover .reconnect {
				color: var(--color-ink-soft);
			}
		}
		.open-files {
			min-width: 0;
			margin-right: 0.25rem;
			padding: 0.125rem 0.375rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-sm);
			letter-spacing: 0;
			text-transform: none;
			color: var(--color-ink-soft);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.tools {
			display: flex;
			gap: 0.125rem;
			text-transform: none;
		}
		.search {
			width: calc(100% - 0.5rem);
			margin: 0 0.25rem 0.25rem;
			padding-block: 0.125rem;
			border-radius: var(--radius-sm);
		}
		.note,
		.failure {
			padding-inline: 0.5rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.note {
			color: var(--color-muted);
			&.empty {
				margin-left: 1rem;
				padding-block: 0.25rem;
			}
		}
		.failure {
			padding-top: 0.25rem;
			color: var(--color-bad);
		}
	}
</style>
