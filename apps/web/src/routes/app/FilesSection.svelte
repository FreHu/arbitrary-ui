<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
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
	import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { loadJson, recordOf, save } from '@arbitrary-ui/core/input/storage';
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
		ontogether
	}: {
		ws: Workspace;
		/** Opens files once, read and not remembered: for browsers that can't keep them. */
		onopenfiles: () => void;
		/** Several files picked together, to compare side by side. */
		oncompare: (at: Current[]) => void;
		onopen: (at: Current) => void;
		/** Opens a folder's files of a type as one (`dir` under the opened one, '' for itself): a playlist of its songs. */
		ontogether: (id: string, dir: string, type: FileType) => void;
	} = $props();

	const isCurrent = (id: string, path?: string) =>
		ws.current?.id === id && ws.current.path === path;

	async function open(at: Current) {
		const o = ws.opened.find((x) => x.entry.id === at.id);
		if (o?.access !== 'granted' && (await ws.reconnect(at.id)) !== 'granted')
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

	const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
	const reason = (e: unknown) =>
		t('sidebar.changeFailed', {
			reason: e instanceof Error ? e.message : String(e)
		});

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
			if (done && e.mode === 'file') void open({ id: e.id, path: done });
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
		const name = baseName(path);
		const others = kind === 'file' ? await ws.goesWith(id, path) : [];
		const question = others.length
			? t('sidebar.deleteConfirmWith', {
					name,
					others: listOf(others, 'conjunction')
				})
			: t('sidebar.deleteConfirm', { name, kind });
		if (!confirm(question)) return;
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
				onclick: () => void duplicate(id, path)
			});
		items.push(
			{ separator: true },
			{ label: t('sidebar.delete'), onclick: () => void remove(id, path, kind) }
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
		else if (e.key === 'Delete') void remove(id, path, kind);
		else return;
		e.preventDefault();
	}

	const item =
		'flex w-full min-w-0 items-center gap-1.5 rounded px-2 py-1 text-left text-xs';
	const itemOff = 'text-ink-soft hover:bg-tint';
	const itemOn = 'bg-accent-soft text-accent';
	const tool = 'rounded p-0.5 text-muted hover:bg-tint hover:text-ink-soft';
</script>

{#snippet nameField(label: string)}
	{#if editing}
		<div class="px-1 py-0.5">
			<input
				bind:value={editing.value}
				{@attach selectStem}
				onkeydown={(e) => {
					if (e.key === 'Enter') void commitName();
					else if (e.key === 'Escape') editing = undefined;
					else return;
					e.preventDefault();
				}}
				oninput={() => editing && (editing.error = undefined)}
				onblur={() => void commitName()}
				aria-label={label}
				aria-invalid={!!editing.error}
				spellcheck="false"
				class="w-full rounded border border-accent-solid bg-surface px-1.5 py-0.5 text-xs outline-none"
			/>
			{#if editing.error}
				<p
					role="alert"
					class="px-1 pt-0.5 text-[11px] text-bad"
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
			class="{item} {isCurrent(id, f.path) ? itemOn : itemOff}"
			aria-current={isCurrent(id, f.path) ? 'true' : undefined}
			use:tooltip={f.path}
			onclick={() => open({ id, path: f.path })}
			oncontextmenu={(e) => openMenu(e, itemsFor(id, f.path, 'file'))}
			onkeydown={(e) => onItemKey(e, id, f.path, 'file')}
		>
			<span class="truncate">{text}</span>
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
			class="{tool} invisible group-hover/row:visible focus-visible:visible"
			use:tooltip={together.title()}
			onclick={() => ontogether(id, dir, type)}
		>
			<Icon
				class="size-3.5"
				aria-hidden="true"
			/>
			<span class="sr-only">{together.label(name)}</span>
		</button>
	{/each}
{/snippet}

{#snippet subfolders(
	id: string,
	node: DirNode<FolderFile>,
	files: FolderFile[]
)}
	<ul class="ml-3 border-l border-line pl-1">
		{@render newField(id, node.path)}
		{#each node.dirs as d (d.path)}
			{@const shown = isOpen(id, d.path)}
			<li>
				{#if editing?.mode === 'rename' && editing.id === id && editing.path === d.path}
					{@render nameField(t('sidebar.renameTo', { name: d.name }))}
				{:else}
					<div class="group/row flex items-center">
						<button
							class="{item} {itemOff}"
							aria-expanded={shown}
							use:tooltip={d.path}
							onclick={() => toggle(id, d.path)}
							oncontextmenu={(e) => openMenu(e, itemsFor(id, d.path, 'folder'))}
							onkeydown={(e) => onItemKey(e, id, d.path, 'folder')}
						>
							<IconChevronRight
								class="size-3 shrink-0 text-muted transition-transform {shown
									? 'rotate-90'
									: ''}"
								aria-hidden="true"
							/>
							<IconFolder
								class="size-3.5 shrink-0"
								aria-hidden="true"
							/>
							<span class="truncate">{d.name}</span>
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
			class="mr-1 min-w-0 truncate rounded border border-line px-1.5 py-0.5 text-xs font-medium tracking-normal text-ink-soft normal-case hover:bg-subtle"
			use:tooltip={t(
				supported() ? 'sidebar.openFilesTitle' : 'app.openFilesTitle'
			)}
			onclick={async () => {
				if (!supported()) return onopenfiles();
				const picked = await ws.pickFiles();
				if (picked.length > 1) oncompare(picked);
				else if (picked[0]) onopen(picked[0]);
			}}
		>
			{t('app.openFiles')}
		</button>
		{#if supported()}
			<span class="flex gap-0.5 normal-case">
				<button
					class={tool}
					use:tooltip={t('sidebar.openFolderTitle')}
					onclick={async () => {
						const o = await ws.pickFolder();
						const path = o?.files?.[0]?.path;
						if (o && path) onopen({ id: o.entry.id, path });
					}}
				>
					<IconFolderPlus
						class="size-3.5"
						aria-hidden="true"
					/>
					<span class="sr-only">{t('sidebar.openFolder')}</span>
				</button>
			</span>
		{/if}
	{/snippet}
	{#if !supported()}
		<p class="px-2 text-xs text-muted">{t('sidebar.unsupported')}</p>
	{:else if !ws.opened.length}
		<p class="px-2 text-xs text-muted">{t('sidebar.noneOpened')}</p>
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
			class="mx-1 mb-1 w-[calc(100%-0.5rem)] rounded border border-line bg-surface px-2 py-0.5 text-xs"
		/>
	{/if}
	<ul class="au-files">
		{#each ws.opened as o (o.entry.id)}
			{@const { id, kind, name } = o.entry}
			{@const found =
				searching && o.files ? searchFiles(o.files, query) : undefined}
			{@const shown = searching || isOpen(id)}
			{#if matches(o)}
				<li class="group">
					<div class="group/row flex items-center">
						<button
							class="{item} {kind === 'file' && isCurrent(id)
								? itemOn
								: itemOff} {o.access === 'granted' ? '' : 'opacity-60'}"
							use:tooltip={o.access === 'granted'
								? name
								: t('sidebar.reconnectTitle', { name })}
							aria-expanded={kind === 'folder' && o.access === 'granted'
								? shown
								: undefined}
							onclick={() =>
								kind === 'folder' && o.access === 'granted'
									? toggle(id)
									: open({ id })}
							oncontextmenu={kind === 'folder' && o.access === 'granted'
								? (e) => openMenu(e, itemsFor(id, '', 'folder', true))
								: undefined}
						>
							{#if kind === 'folder'}
								<IconChevronRight
									class="size-3 shrink-0 text-muted transition-transform {shown
									&& o.access === 'granted'
										? 'rotate-90'
										: ''}"
									aria-hidden="true"
								/>
								<IconFolder
									class="size-3.5 shrink-0"
									aria-hidden="true"
								/>
							{:else}
								<IconFileJson
									class="size-3.5 shrink-0"
									aria-hidden="true"
								/>
							{/if}
							<span class="truncate">{name}</span>
							{#if o.access !== 'granted'}
								<!-- Darker on the hover tint, where the muted grey falls under 4.5:1. -->
								<span
									class="ml-auto shrink-0 text-[10px] text-muted group-hover/row:text-ink-soft"
								>
									{t('sidebar.reconnect')}
								</span>
							{/if}
						</button>
						{#if o.files && o.access === 'granted'}
							{@render togetherButtons(id, '', name, o.files)}
						{/if}
						<button
							class="{tool} invisible group-hover/row:visible focus-visible:visible"
							use:tooltip={t('sidebar.forgetTitle', { name })}
							onclick={() => ws.forget(id)}
						>
							<IconX
								class="size-3.5"
								aria-hidden="true"
							/>
							<span class="sr-only">{t('sidebar.forget', { name })}</span>
						</button>
					</div>
					{#if found}
						<ul class="ml-3 border-l border-line pl-1">
							{#each found as f (f.path)}
								<li>{@render fileButton(id, f, f.path)}</li>
							{/each}
						</ul>
					{:else if o.files && shown}
						{#if o.files.length || o.emptyDirs?.length || editing?.id === id}
							{@render subfolders(id, fileTree(o.files, o.emptyDirs), o.files)}
						{:else}
							<p class="ml-4 px-2 py-1 text-xs text-muted">
								{t('sidebar.noDataFiles')}
							</p>
						{/if}
					{/if}
				</li>
			{/if}
		{/each}
	</ul>
	{#if searching && !ws.opened.some(matches)}
		<p class="px-2 text-xs text-muted">{t('sidebar.noMatchingFiles')}</p>
	{/if}
	{#if failure}
		<p
			role="alert"
			class="px-2 pt-1 text-xs text-bad"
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
