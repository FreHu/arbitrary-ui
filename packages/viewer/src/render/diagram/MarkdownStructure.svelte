<script
	lang="ts"
	module
>
	/** Holds how the files of a document are listed, and the linked documents read for it. */
	interface Listed {
		place: LinkedPlace;
		reads: ReadonlyMap<string, Read>;
	}
	/**
	 * Tells how the files of a document are listed in the view of it, or were as that view went: a pane beside it closed,
	 * or the preview took its place. A view made anew for the same document starts so. Asked, not handed over: where a
	 * pane moves, the new view is made before the old one goes.
	 */
	const listed = new WeakMap<MarkdownDoc, () => Listed>();
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import IconFileText from '~icons/lucide/file-text';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import {
		namedFences,
		type MarkdownDoc
	} from '@arbitrary-ui/core/infer/markdown';
	import { wholeMasked } from '@arbitrary-ui/core/infer/as-shown';
	import { folderOf } from '@arbitrary-ui/core/input/folder-path';
	import { masksFor } from '@arbitrary-ui/core/input/masked-file';
	import { valueMatcher } from '@arbitrary-ui/core/infer/value-search';
	import {
		documentLinks,
		encodedPath
	} from '@arbitrary-ui/core/input/document-files';
	import { AsyncValue } from '../async-value.svelte.ts';
	import type { LocalFile } from '../context';
	import { inBackground } from '../in-background';
	import { PICKS, picks } from '../picks.svelte.ts';
	import {
		DocumentFind,
		type Searchable
	} from '../find/document-find.svelte.ts';
	import DocumentFindBox from '../find/DocumentFindBox.svelte';
	import ContextMenu from '../ContextMenu.svelte';
	import type { MenuItem } from '../menu';
	import { toast } from '../toast';
	import { LinkFollower } from '../link-follower.svelte.ts';
	import FollowerNote from '../FollowerNote.svelte';
	import type { LinkPlaces, OpenLink } from '../links';
	import type { ViewerSettings } from '../../types';
	import LinkedDiagram from './LinkedDiagram.svelte';
	import LinkedList from './LinkedList.svelte';
	import ModeButtons from './ModeButtons.svelte';
	import {
		EXPANDED,
		expands,
		fenceId,
		LinkedFilesModel,
		linkedFiles,
		pageId,
		unmaskedPaths,
		type FileNode,
		type LinkedPlace,
		type Read
	} from './linked-files.svelte.ts';

	/**
	 * Shows the structure of a markdown file: the files it shows and links to. How its text is made up is nothing a
	 * reader thinks in, so none of that shows.
	 */
	let {
		doc,
		name,
		settings,
		find: shared,
		onsearchable,
		linkPlaces,
		localFile,
		openedAlone = false,
		openLink,
		onjump
	}: {
		doc: MarkdownDoc;
		/** Holds the file's name. */
		name?: string;
		settings: Pick<ViewerSettings, 'auiOptions' | 'schemaOptions' | 'format'>;
		/** Takes a find shared with other views of the document; unset, this view has its own. */
		find?: DocumentFind;
		/** Hands over the names listed, for the shared find to search; unset where another view shows what it searches. */
		onsearchable?: (searchable: Searchable) => void;
		/** Says what is at the paths the document names; unset where the host can't tell. */
		linkPlaces?: LinkPlaces;
		/** Reads a linked document, as it opens in the list. */
		localFile?: LocalFile;
		/** Tells that the file was opened without its folder, in a host that can open one. */
		openedAlone?: boolean;
		openLink?: OpenLink;
		/** Shows a part of the document in the preview, by its path, in place of this view; unset where the host can't. */
		onjump?: (path: Path) => void;
	} = $props();

	const links = $derived(documentLinks(doc, settings));
	const hrefs = $derived(links.map((l) => l.href));
	/** Holds what the host found at the document's own name, then at each link. */
	const places = new AsyncValue(
		() => linkPlaces?.([encodedPath(name ?? ''), ...hrefs]),
		{ keep: true }
	);
	const found = $derived(
		places.current?.length === hrefs.length + 1 ? places.current : undefined
	);
	const own = $derived.by(() => {
		const at = found?.[0];
		return at?.kind === 'file' ? at.path : name;
	});
	const top = $derived(
		linkedFiles(
			links,
			found?.slice(1),
			hrefs,
			unmaskedPaths(doc, [settings.auiOptions])
		)
	);
	const model = new LinkedFilesModel(
		() => top,
		() => own,
		() => ({
			linkPlaces,
			localFile,
			masksOn: (path) =>
				path === own
					? settings.auiOptions
					: masksFor(path, {
							value: doc,
							auiOptions: settings.auiOptions,
							dir: folderOf(own ?? '')
						})
		})
	);
	$effect.pre(() => {
		void name;
		untrack(() => model.reset());
	});

	const kept = picks();
	const mode = $derived(
		kept.get(PICKS.linkedMode) === 'diagram' ? 'diagram' : 'list'
	);

	const format = (n: number) => formatCount(n, settings.format.locale);
	const follower = new LinkFollower(() => openLink);
	function onclick(e: MouseEvent) {
		const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
		if (a) follower.click(e, a);
	}

	let menu = $state.raw<{ x: number; y: number; items: MenuItem[] }>();
	/** Opens the menu of a document, on its line, row or box, or that of the document shown, anywhere else. */
	function oncontextmenu(e: MouseEvent) {
		const target = e.target as Element;
		// The menu key is pressed on the drawing as a whole, which names the row it is at.
		const active = target.getAttribute('aria-activedescendant');
		const at =
			target.closest<HTMLElement>('[data-line], [data-place]')
			?? (active
				? (target.getRootNode() as Document | ShadowRoot).getElementById(active)
				: undefined);
		const id = at?.dataset.line ?? at?.dataset.place;
		const node = nodes.find((n) => n.id === id);
		// A file with nothing to expand keeps the browser's own menu.
		if (node ? !expands(node) : id !== undefined || !nodes.some(expands))
			return;
		e.preventDefault();
		openMenu(e.clientX, e.clientY, node);
	}
	/** Opens the menu of `node`'s document, or of the one shown, at a point of the window. */
	function openMenu(x: number, y: number, node: FileNode | undefined) {
		const expand = (oneLevel: boolean) => () =>
			inBackground(expandAll(node, oneLevel));
		menu = {
			x,
			y,
			items: [
				{ title: node?.file.name ?? name ?? '' },
				{ label: t('linked.expandLevel'), onclick: expand(true) },
				{ label: t('common.expandAll'), onclick: expand(false) },
				{
					label: t('common.collapseAll'),
					onclick: () => {
						model.collapseAll(node);
						if (!node) inBackground(diagram?.fit() ?? Promise.resolve());
					}
				}
			]
		};
	}
	async function expandAll(node: FileNode | undefined, oneLevel: boolean) {
		const work = model.expandAll(node, oneLevel);
		if (node) await diagram?.hold(node.id, work);
		const all = await work;
		if (!node) await diagram?.fit();
		if (!all)
			toast(t('linked.expanded', { n: format(EXPANDED), count: EXPANDED }));
	}

	// svelte-ignore state_referenced_locally
	const find = shared ?? new DocumentFind();
	/** Lists the files as listed now, those of open documents among them. */
	const nodes = $derived.by(() => {
		const all = (of?: FileNode): FileNode[] =>
			model.under(of).flatMap((n) => (n.read ? [n, ...all(n)] : [n]));
		return all();
	});
	const fences = $derived(namedFences(doc));
	/** Lists the lines whose names a mask covers in the document: no search finds them. */
	const covered = $derived(
		new Set([
			...nodes.flatMap((n) => (n.file.masked ? [n.id] : [])),
			...top.web.flatMap((p) => (p.masked ? [pageId(p.href)] : [])),
			...(wholeMasked(settings.auiOptions) ? fences.map(fenceId) : [])
		])
	);
	/** Lists what the search looks through, and the line of each: the diagram has no fences. */
	const named = $derived(
		[
			...nodes.map((n) => ({ id: n.id, name: n.file.name })),
			...(mode === 'list'
				? fences.map((f) => ({ id: fenceId(f), name: f.name }))
				: [])
		].filter((n) => !covered.has(n.id))
	);
	const names = $derived(named.map((n) => n.name));
	$effect(() => {
		const value = names;
		untrack(() => {
			const masks = () => covered.size > 0;
			if (!shared) find.setDocument(value, undefined, undefined, masks);
			else onsearchable?.({ value, masks });
		});
	});
	/** Finds the line of the match in view, where it is these names that are searched. */
	const current = $derived.by(() => {
		const i = find.at === undefined ? undefined : find.current?.path[0];
		return find.document === names && typeof i === 'number'
			? named[i]?.id
			: undefined;
	});
	const matcher = $derived.by(() => {
		const text = find.query.trim();
		try {
			return text ? valueMatcher({ text, regex: find.regex }) : undefined;
		} catch {
			// Half a regular expression: the search box says so.
			return undefined;
		}
	});
	const matches = (id: string, name: string) =>
		!covered.has(id) && !!matcher?.name(name);

	let scroller = $state<HTMLElement>();
	let diagram = $state<ReturnType<typeof LinkedDiagram>>();
	/** Tells how the view is now, for a host to put it back (restore). */
	export const place = (): LinkedPlace => ({
		...model.place(),
		top: scroller?.scrollTop,
		drawing: diagram?.place()
	});
	/** Holds where to move to once what was open is listed again. */
	let wanted = $state.raw<LinkedPlace>();
	/** Opens what was open when `place` told, and moves there. */
	export async function restore(
		at: LinkedPlace,
		reads?: ReadonlyMap<string, Read>
	) {
		await model.restore(at, reads);
		wanted = at;
		if (reads) await model.readAgain();
	}
	const before = untrack(() => listed.get(doc)?.());
	$effect.pre(() => {
		if (before)
			untrack(() => inBackground(restore(before.place, before.reads)));
	});
	$effect.pre(() => {
		const of = doc;
		const now = (): Listed =>
			untrack(() => ({ place: place(), reads: model.reads }));
		listed.set(of, now);
		return () => {
			// The view that took over tells of itself.
			if (listed.get(of) !== now) return;
			const last = now();
			listed.set(of, () => last);
		};
	});
	$effect(() => {
		const at = wanted;
		// The files are in their groups only once the host has said what is there.
		if (!at || places.pending) return;
		wanted = undefined;
		inBackground(
			tick().then(() => {
				if (scroller && at.top !== undefined) scroller.scrollTop = at.top;
				if (at.drawing) diagram?.restore(at.drawing);
			})
		);
	});
</script>

{#snippet modes()}
	<ModeButtons
		modes={[
			{
				mode: 'list',
				name: t('linked.modeList'),
				title: t('linked.modeListTitle')
			},
			{
				mode: 'diagram',
				name: t('linked.modeDiagram'),
				title: t('linked.modeDiagramTitle')
			}
		]}
		{mode}
		onpick={(m) => kept.set(PICKS.linkedMode, m)}
	/>
{/snippet}

<div class="au-linked-files pane">
	{#if !shared}
		<div
			class="search"
			role="search"
		>
			<DocumentFindBox
				{find}
				label={t('find.placeholder')}
				count={format}
			/>
		</div>
	{/if}
	<!-- Its links are followed by delegation: a click on one, or Enter on its line. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="shown"
		{onclick}
		onauxclick={onclick}
		{oncontextmenu}
	>
		{#if mode === 'diagram'}
			<LinkedDiagram
				bind:this={diagram}
				{model}
				name={name ?? ''}
				{format}
				{matches}
				{current}
				{modes}
				onmenu={(button, node) => {
					const r = button.getBoundingClientRect();
					openMenu(r.left, r.bottom + 4, node);
				}}
			/>
		{:else}
			<div
				bind:this={scroller}
				class="scroller"
			>
				{@render list()}
			</div>
			<div class="modes">{@render modes()}</div>
		{/if}
	</div>
	<FollowerNote {follower} />
	{#if menu}
		<ContextMenu
			{...menu}
			onclose={() => (menu = undefined)}
		/>
	{/if}
</div>

{#snippet list()}
	<div class="page">
		<p class="head">
			<IconFileText
				class="icon"
				aria-hidden="true"
			/>
			<span class="name">{name}</span>
			{#if top.files.length}
				<span class="count">
					{t('linked.files', {
						count: top.files.length,
						n: format(top.files.length)
					})}
				</span>
			{/if}
		</p>
		{#if !top.files.length && !fences.length}<p class="quiet">
				{t('linked.none')}
			</p>
		{:else if openedAlone && top.files.length}<p class="quiet">
				{t('linked.alone')}
			</p>{/if}
		<LinkedList
			{model}
			web={top.web}
			{fences}
			{onjump}
			{format}
			{matches}
			{current}
		/>
	</div>
{/snippet}

<style>
	@layer reset, base, components;
	@layer components {
		.pane {
			display: grid;
			position: relative;
			height: 100%;
			/* The last row, the list, takes what the search leaves. */
			grid-template-rows: minmax(0, 1fr);
			/* As wide as its host, however long a name: the name is cut, not the buttons. */
			grid-template-columns: minmax(0, 1fr);
			&:has(> .search) {
				grid-template-rows: auto minmax(0, 1fr);
			}
			background-color: var(--color-canvas);
		}
		.search {
			border-bottom: 1px solid var(--color-line);
			background-color: var(--color-surface);
			padding: 0.25rem 0.5rem;
		}
		.shown {
			position: relative;
			min-height: 0;
		}
		.scroller {
			height: 100%;
			overflow: auto;
			/* Its last line scrolls clear of the buttons. */
			padding: 0.75rem 0.75rem 3.5rem;
		}
		.modes {
			position: absolute;
			right: 0.5rem;
			bottom: 0.5rem;
		}
		.page {
			max-width: 52rem;
			margin-inline: auto;
		}
		.head {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding-inline: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.head :global(.icon) {
			flex: none;
			width: 1rem;
			height: 1rem;
			color: var(--color-muted);
		}
		.name {
			font-weight: 600;
			overflow-wrap: anywhere;
		}
		.count,
		.quiet {
			color: var(--color-muted);
		}
		.quiet {
			padding: 0.25rem 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
	}
</style>
