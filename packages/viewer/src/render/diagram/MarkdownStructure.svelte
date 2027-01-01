<script lang="ts">
	import { untrack } from 'svelte';
	import IconFileText from '~icons/lucide/file-text';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import {
		namedFences,
		type MarkdownDoc
	} from '@arbitrary-ui/core/infer/markdown';
	import { valueMatcher } from '@arbitrary-ui/core/infer/value-search';
	import {
		documentLinks,
		encodedPath
	} from '@arbitrary-ui/core/input/document-files';
	import { AsyncValue } from '../async-value.svelte.ts';
	import type { LocalFile } from '../context';
	import { PICKS, picks } from '../picks.svelte.ts';
	import {
		DocumentFind,
		type Searchable
	} from '../find/document-find.svelte.ts';
	import DocumentFindBox from '../find/DocumentFindBox.svelte';
	import { LinkFollower } from '../link-follower.svelte.ts';
	import FollowerNote from '../FollowerNote.svelte';
	import type { LinkPlaces, OpenLink } from '../links';
	import type { ViewerSettings } from '../../types';
	import LinkedDiagram from './LinkedDiagram.svelte';
	import LinkedList from './LinkedList.svelte';
	import ModeButtons from './ModeButtons.svelte';
	import {
		fenceId,
		LinkedFilesModel,
		linkedFiles,
		type FileNode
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
	const top = $derived(linkedFiles(links, found?.slice(1), hrefs));
	const model = new LinkedFilesModel(
		() => top,
		() => own,
		() => ({ linkPlaces, localFile })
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

	// svelte-ignore state_referenced_locally
	const find = shared ?? new DocumentFind();
	/** Lists the files as listed now, those of open documents among them. */
	const nodes = $derived.by(() => {
		const all = (of?: FileNode): FileNode[] =>
			model.under(of).flatMap((n) => (n.read ? [n, ...all(n)] : [n]));
		return all();
	});
	const fences = $derived(namedFences(doc));
	/** Lists what the search looks through, and the line of each: the diagram has no fences. */
	const named = $derived([
		...nodes.map((n) => ({ id: n.id, name: n.file.name })),
		...(mode === 'list'
			? fences.map((f) => ({ id: fenceId(f), name: f.name }))
			: [])
	]);
	const names = $derived(named.map((n) => n.name));
	$effect(() => {
		const value = names;
		untrack(() => {
			if (!shared) find.setDocument(value);
			else onsearchable?.({ value, masks: () => false });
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
	const matches = (name: string) => !!matcher?.name(name);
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
	>
		{#if mode === 'diagram'}
			<LinkedDiagram
				{model}
				name={name ?? ''}
				{format}
				{matches}
				{current}
				{modes}
			/>
		{:else}
			<div class="scroller">{@render list()}</div>
			<div class="modes">{@render modes()}</div>
		{/if}
	</div>
	<FollowerNote {follower} />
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
