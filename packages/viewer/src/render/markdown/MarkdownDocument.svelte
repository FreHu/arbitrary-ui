<script lang="ts">
	import {
		markdownDocHtml,
		markdownHidden,
		markdownHiddenTexts,
		type MarkdownDoc
	} from '@arbitrary-ui/core/infer/markdown';
	import { pathAttr, settings, type ValueEditing } from '../context';
	import Markdown, { markdownOptions } from './Markdown.svelte';
	import { untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import MarkdownContents from './MarkdownContents.svelte';
	import {
		hasContents,
		levelAbove,
		placedHeadings,
		type PlacedHeading
	} from './markdown-contents';
	import {
		getOutlineFound,
		hasOutlineFound,
		outlineShown
	} from '../diagram/outline-shown.svelte';
	import { linkTitle } from './markdown-embed';
	import MarkdownData from './MarkdownData.svelte';
	import MarkdownEmbed from './MarkdownEmbed.svelte';
	import MarkdownTable from './MarkdownTable.svelte';
	import MarkdownToc from './MarkdownToc.svelte';
	import NotInPlace from '../NotInPlace.svelte';
	import Value from '../Value.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { enclosingWebImages, pageWebImages } from '../web-images.svelte';
	import WebImagesOffer from '../WebImagesOffer.svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import ProseField, { preloadLive } from './ProseField.svelte';
	import HiddenTextsNote from './HiddenTextsNote.svelte';
	import InsertGap from './InsertGap.svelte';
	import { firstInView, holdStill, stillPage } from './hold-still';
	import { OWN_CLICK, type Draft, type Still } from './prose-editing';
	import { whenFree } from '../when-free';
	import { sayLost } from '../lost-edit';

	/**
	 * Renders a markdown file: its front matter as fields, then its text in order, each GFM table a table
	 * like any rows (sorting, filters, charts), each fenced block of data (JSON, YAML, TOML, CSV, XML, logs) as its data
	 * (MarkdownData), the rest rendered, in one pass: references reach
	 * definitions across tables, and footnotes number through the file and list at its end. Text
	 * keeps a reading width. A document with a few headings has an outline of them, beside the
	 * text or above it (MarkdownContents). A link that embeds a file beside it shows that file
	 * (MarkdownEmbed); in a file shown that way (`embedded`), it stays a link. An embedded markdown
	 * file reads as a section of the document: its headings sit under the one above the embed, and
	 * the outline lists them.
	 */
	let {
		doc,
		path = [],
		embedded = false,
		headingShift = 0,
		titleHref
	}: {
		doc: MarkdownDoc;
		/** Holds where the document sits: nothing for the page's own, the embed's place for a file it embeds. */
		path?: Path;
		/** Marks a markdown file another embeds: no outline of its own, and its own embeds stay links. */
		embedded?: boolean;
		/** Moves its headings this many levels deeper. */
		headingShift?: number;
		/** Makes the heading it opens with a link here: the embedded file it stands for. */
		titleHref?: string;
	} = $props();

	const s = settings();
	const uid = $props.id();
	/** Holds its images from the web, counted over every piece of it: the page's (Preview's), else its own, offered here. */
	const enclosing = enclosingWebImages();
	const images = enclosing ?? pageWebImages();
	const html = $derived.by(() => {
		const out = markdownDocHtml(doc, {
			...markdownOptions(s, `${uid}-`, images),
			markPlaces: true,
			headingShift
		});
		const first = out.blocks[0];
		return titleHref && first !== undefined
			? {
					...out,
					blocks: [linkTitle(first, titleHref), ...out.blocks.slice(1)]
				}
			: out;
	});
	const at = (...rest: Path) => [...path, ...rest];

	/** Holds the markdown files its embeds show, by the embed's block, with where each is rendered. */
	const shownFiles = new SvelteMap<
		number,
		{ doc: MarkdownDoc; root: HTMLElement }
	>();
	const headings = $derived(
		placedHeadings(
			doc,
			new Map([...shownFiles].map(([block, f]) => [block, f.doc]))
		)
	);
	const contents = $derived(!embedded && hasContents(headings));
	const headingPath = (h: PlacedHeading) =>
		h.embed === undefined
			? at('blocks', h.block, 'text', h.part)
			: at('blocks', h.embed, 'value', 'blocks', h.block, 'text', h.part);
	const rootOf = (block: number) => shownFiles.get(block)?.root;

	const outline = outlineShown();
	// Tells Preview's corner whether there's an outline to show or hide, embedded files' headings counted.
	// svelte-ignore state_referenced_locally
	const found = !embedded && hasOutlineFound() ? getOutlineFound() : undefined;
	$effect(() => {
		if (!found) return;
		found.has = contents;
		return () => {
			found.has = false;
		};
	});

	$effect(() => {
		if (s.edit) preloadLive();
	});

	/** Tells whether new elements can be put down: editing on, the page's own file, not one it embeds. */
	const inserts = $derived(!embedded && path.length === 0 && !!s.edit);

	/** Lists the texts of each block a person could read and doesn't see: of the page's own file, while it is read. */
	const hiddenTexts = $derived(
		embedded || path.length || s.edit ? undefined : markdownHiddenTexts(doc)
	);
	/** Holds the view of the file whose hidden texts the reader asked to see: another file starts without. */
	let asked = $state.raw<unknown>();
	const thisView = $derived(s.choices ?? s);
	const showsHidden = $derived(!!hiddenTexts && asked === thisView);

	/** Lists what each text block has that the page draws nothing for: shown while the text can be changed. */
	const hidden = $derived(
		inserts || showsHidden ? markdownHidden(doc) : undefined
	);

	/** Names the front matter where Edit reads and writes it. */
	const FRONT = ['frontMatter'];
	/** Tells whether a mask hides something in the front matter, which its field would show. */
	const frontMasked = $derived(!!s.maskedAt?.(at(...FRONT)));
	/** Tells whether a click opens the front matter as written: editing on, the page's own file. */
	const editsFront = $derived(
		!embedded
			&& path.length === 0
			&& !frontMasked
			&& !!s.edit
			&& s.edit.prose(FRONT) !== undefined
	);
	/** Tells TOML's front matter from YAML's by its first line that says something: `key = …` or `[table]`. */
	const isToml = (source: string) =>
		/^(?:\s*(?:#.*)?\n)*\s*(?:\[|[\w."'-]+\s*=)/.test(source);
	/** Holds the front matter's open field: what it held when opened, and what is typed. */
	// Raw: the field writes into its draft, which nothing here follows.
	let front = $state.raw<{
		was: string;
		draft: Draft;
		edit: ValueEditing;
		still: Still;
	}>();
	/** Holds the front matter as written now, for its field. */
	const frontSource = $derived(
		editsFront || front ? s.edit?.prose(FRONT) : undefined
	);
	// Ended by the host with something typed: said, as nothing can take it any more.
	$effect(() => {
		if (s.edit || !front) return;
		const { was, draft } = front;
		if (!draft.busy && draft.text !== (draft.saved ?? was)) sayLost(draft.text);
		front = undefined;
	});
	function openFront(el: Element) {
		const still = { y: el.getBoundingClientRect().top };
		whenFree(s.edit, () => showFront(still));
	}
	function showFront(still: Still) {
		const source = s.edit?.prose(FRONT);
		if (!s.edit || source === undefined) return;
		front = {
			edit: s.edit.started(),
			still,
			was: source,
			draft: { text: source, caret: 0, focused: true, busy: false }
		};
	}

	let article = $state<HTMLElement>();
	// Edit shows lines for what is hidden, and takes them away, and so does the note above: what the reader looks at stays,
	// first of all the note, whose button they pressed.
	let seen: ReturnType<typeof firstInView>[] = [];
	$effect.pre(() => {
		void [inserts, showsHidden];
		seen = untrack(() => [
			firstInView(article, '.au-hidden-texts'),
			firstInView(article)
		]);
	});
	$effect(() => {
		void [inserts, showsHidden];
		const was = seen.find((x) => x?.el.isConnected);
		if (was) holdStill(was.el, was.y, () => was.el.getBoundingClientRect().top);
		seen = [];
	});
	/** Holds the page where the reader went on from a field, once its text is drawn. */
	let hold: (() => void) | undefined;
	$effect.pre(() => {
		void html;
		hold = untrack(() => stillPage(article));
	});
	$effect(() => {
		void html;
		untrack(() => hold?.());
		hold = undefined;
	});
</script>

<!-- What a table or a data block hides, in lines beside it: a table's cells move as it is sorted. -->
{#snippet hiddenLines(i: number)}
	{#if showsHidden}
		{#each hiddenTexts?.[i] as { text }, n (n)}
			<p class="au-prose-hidden shown">{text}</p>
		{/each}
	{/if}
{/snippet}

<article
	bind:this={article}
	class={['au-markdown-doc doc', { railed: contents && outline.shown }]}
>
	<div class="body">
		{#if !enclosing}<WebImagesOffer {images} />{/if}
		{#if hiddenTexts}
			<HiddenTextsNote
				texts={hiddenTexts.flat()}
				shown={showsHidden}
				onshow={(on) => (asked = on ? thisView : undefined)}
			/>
		{/if}
		{#if doc.frontMatter !== undefined && doc.frontMatter !== null}
			{#if front && frontSource !== undefined}
				<ProseField
					source={frontSource}
					code={isToml(frontSource) ? 'toml' : 'yaml'}
					caret={front.draft.caret}
					draft={front.draft}
					still={front.still}
					note={[front.was, front.draft.saved].includes(frontSource)
						? undefined
						: t('value.markdownEditChanged')}
					save={(to) =>
						front?.edit.writeProse(FRONT, to) ?? Promise.resolve('')}
					onclose={() => (front = undefined)}
				/>
			{:else if editsFront}
				<!-- The fields keep their own clicks (a link, a menu); the rest of the box opens them as written.
				     A group, not a button: a button can't hold the fields' own buttons and links. Enter on it
				     opens them as the click does, so the keyboard reaches it as the pointer does. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
				<div
					class="front au-prose-editable"
					tabindex="0"
					role="group"
					aria-label={t('value.frontMatterEdit')}
					onclick={(e) => {
						if (!(e.target as Element).closest(OWN_CLICK))
							openFront(e.currentTarget);
					}}
					onkeydown={(e) => {
						if (e.key === 'Enter' && e.target === e.currentTarget) {
							e.preventDefault();
							openFront(e.currentTarget);
						}
					}}
				>
					{@render frontFields()}
				</div>
			{:else}
				{@render frontFields()}
			{/if}
		{/if}
		<!-- Before the first block, after the front matter: the others go after each block. -->
		{#if inserts && s.edit && doc.blocks.length > 0}
			<InsertGap
				after={[]}
				edit={s.edit}
			/>
		{/if}
		{#each doc.blocks as block, i (i)}
			{#if block.kind === 'text'}
				<!-- The outline finds a heading's block by its number, among its own file's blocks. -->
				<div
					class="text"
					data-block={i}
					data-path={pathAttr(s, at('blocks', i, 'text'))}
				>
					<Markdown
						text={{ html: html.blocks[i] ?? '' }}
						path={at('blocks', i, 'text')}
						hidden={hidden?.[i]}
						texts={showsHidden ? hiddenTexts?.[i] : undefined}
					/>
				</div>
			{:else if block.kind === 'table'}
				<MarkdownTable
					table={block}
					path={at('blocks', i, 'rows')}
				/>
				{@render hiddenLines(i)}
			{:else if block.kind === 'embed'}
				<MarkdownEmbed
					{block}
					path={at('blocks', i, 'value')}
					link={embedded}
					above={levelAbove(doc, i)}
					onshown={(file) => {
						if (file) shownFiles.set(i, file);
						else shownFiles.delete(i);
					}}
				/>
			{:else if block.kind === 'contents'}
				{#if article}
					<MarkdownToc
						{headings}
						root={article}
						{rootOf}
					/>
				{/if}
			{:else}
				{@render hiddenLines(i)}
				<MarkdownData
					{block}
					path={at('blocks', i, 'value')}
				/>
			{/if}
			<!-- After an element of text, prose-editing.ts puts its own. -->
			{#if inserts && s.edit && block.kind !== 'text'}
				<InsertGap
					after={['blocks', i]}
					edit={s.edit}
				/>
			{/if}
		{/each}
		{#if doc.blocks.length === 0 && !doc.frontMatter}
			{#if inserts && s.edit}
				<InsertGap
					after={[]}
					edit={s.edit}
					shown
				/>
			{:else if !embedded}
				<!-- An empty file, read as a document to write into: said, and how to start where the host writes. -->
				<p class="empty">
					{s.canEdit ? t('value.markdownEmpty') : t('app.noDocument')}
				</p>
			{/if}
		{:else if inserts && s.edit && doc.blocks.length === 0}
			<InsertGap
				after={[]}
				edit={s.edit}
				shown
			/>
		{/if}
		{#if html.footnotes}
			<div class="text">
				<Markdown text={{ html: html.footnotes }} />
			</div>
		{/if}
	</div>
	{#if contents && article && outline.shown}
		<MarkdownContents
			{headings}
			root={article}
			{rootOf}
			pathOf={headingPath}
		/>
	{/if}
</article>

{#snippet frontFields()}
	<!-- Opened as written, whole: its fields aren't changed one by one. -->
	<!-- Made again, as what is in it asks why once. -->
	{#key frontMasked}
		<NotInPlace
			why={frontMasked
				? { why: () => t('value.frontMatterEditMasked') }
				: 'whole'}
		>
			{#if doc.frontMatterError}
				<pre class="error-note">{doc.frontMatterError}</pre>
				<pre
					class="front-text"
					data-path={pathAttr(s, at('frontMatter'))}>{doc.frontMatter}</pre>
			{:else}
				<Value
					value={doc.frontMatter}
					path={at('frontMatter')}
				/>
			{/if}
		</NotInPlace>
	{/key}
{/snippet}

<style>
	@layer reset, base, components;
	@layer components {
		/* Read as a page: where there's room, a margin beside the text on top of the viewer's own
		   (1.625rem in all, VS Code's markdown preview's 26px). */
		.doc {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 1rem;
			/* The page's own margin at its sides, which the rail reaches past. */
			--page-side: 0rem;
			@media (width >= 48rem) {
				--page-side: 0.625rem;
			}
			padding-inline: var(--page-side);
		}
		/* Front matter that doesn't read: what breaks it, over its text. */
		pre {
			white-space: pre-wrap;
			overflow-wrap: anywhere;
		}
		.front-text {
			margin-top: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		/* The outline's rail at the text's end. */
		.railed {
			display: grid;
			grid-template-columns: minmax(0, 1fr) max-content;
			gap: 1rem;
		}
		/* The rail stands in the gutter Preview keeps at the page's right for its corner buttons
		   (.corner-tools), under them and ending where they end, so the text has the room up to it.
		   A host that puts the buttons elsewhere says how far from the page's right edge they end
		   (--au-rail-end). Stacked, the buttons push the rail down (--au-rail-top, MarkdownContents):
		   0.25rem above them, 1.5rem each and 0.25rem between, 0.5rem below. */
		@media screen {
			:global(.au-root:has(> .doc > .corner-tools))
				.railed
				> :global(.au-contents) {
				/* Its own width, not the column's stretched by the margin. */
				justify-self: end;
				margin-right: calc(
					var(--au-rail-end, 0.25rem) - 2rem - var(--page-side)
				);
			}
			:global(.au-root:has(> .doc > .corner-tools > .code-tool ~ .code-tool))
				.railed {
				--au-rail-top: calc(3.75rem + var(--au-corner-gap, 0.25rem));
			}
			:global(
					.au-root:has(
						> .doc > .corner-tools > .code-tool ~ .code-tool ~ .code-tool
					)
				)
				.railed {
				--au-rail-top: calc(5.25rem + 2 * var(--au-corner-gap, 0.25rem));
			}
		}
		/* The page in a column of a readable width in the middle, its tables too: one wider scrolls
		   sideways in it. The display settings' Page width (`data-page-width`, colorScheme.ts) can run it
		   across the whole page instead, where a wide table has the room; the text keeps its width. */
		.body {
			display: flex;
			width: 100%;
			max-width: 80ch;
			min-width: 0;
			flex-direction: column;
			gap: 1rem;
			margin-inline: auto;
		}
		:global([data-page-width='full']) .body {
			max-width: none;
			margin-inline: 0;
		}
		.text {
			max-width: 80ch;
		}
		.empty {
			color: var(--color-muted);
		}
		/* A place to add text between blocks (InsertGap) sits in the middle of the gap and takes none of
		   it: the column's gap counts even an empty item. An empty file's buttons (`.shown`) take their
		   room, as the margin would pull them above the page's top. */
		.body > :global(.au-prose-insert:not(.shown)) {
			margin-block: -0.5rem;
		}
		/* Maximized, the document is a column in the middle of the window, as previews set one, and
		   its tables keep to the column's left edge with the text rather than centring themselves. */
		:global(.au-maximized) .doc {
			max-width: 75rem;
			margin-inline: auto;
		}
		:global(.au-maximized) .doc :global(.sized-to-table.centered) {
			margin-inline: 0;
		}
		@media print {
			.railed {
				display: flex;
			}
		}
	}
</style>
