<script lang="ts">
	import {
		markdownDocHtml,
		type MarkdownDoc
	} from '@arbitrary-ui/core/infer/markdown';
	import { pathAttr, settings } from '../context';
	import Markdown, { markdownOptions } from './Markdown.svelte';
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
		outline
	} from '../diagram/outline-shown.svelte';
	import { linkTitle } from './markdown-embed';
	import MarkdownData from './MarkdownData.svelte';
	import MarkdownEmbed from './MarkdownEmbed.svelte';
	import MarkdownTable from './MarkdownTable.svelte';
	import MarkdownToc from './MarkdownToc.svelte';
	import Value from '../Value.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { enclosingWebImages, pageWebImages } from '../web-images.svelte';
	import WebImagesOffer from '../WebImagesOffer.svelte';

	/**
	 * Renders a markdown file: its front matter as fields, then its text in order, each GFM table a table
	 * like any rows (sorting, filters, charts), each fenced block of data (JSON, YAML, CSV, XML, logs) as its data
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
	/** Holds its images from the web, counted over every piece of it, offered once: the enclosing page's offer for an embedded file. */
	// A document is embedded or not for its whole life: contexts are read once.
	// svelte-ignore state_referenced_locally
	const enclosing = embedded ? enclosingWebImages() : undefined;
	const images = enclosing ?? pageWebImages();
	const html = $derived.by(() => {
		const out = markdownDocHtml(doc, {
			...markdownOptions(s, `${uid}-`, images.shown),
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

	/** Sets the width at which the outline moves beside the text, in rem. */
	const WIDE = 50;
	let article = $state<HTMLElement>();
	let wide = $state(false);
	function measure(node: HTMLElement) {
		const rem = () =>
			parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
		let frame = 0;
		// Changed a frame later: the outline moving changes the document's height, which the
		// observer would otherwise be told of in the same frame.
		const observer = new ResizeObserver(([e]) => {
			const width = e.contentRect.width;
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => (wide = width >= WIDE * rem()));
		});
		observer.observe(node);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	}
</script>

<article
	bind:this={article}
	class="au-markdown-doc doc"
	class:wide={contents && wide && outline.shown}
	{@attach measure}
>
	{#if contents && article && !wide && outline.shown}
		<MarkdownContents
			{headings}
			root={article}
			{rootOf}
			pathOf={headingPath}
			wide={false}
		/>
	{/if}
	<div class="body">
		{#if !enclosing}<WebImagesOffer {images} />{/if}
		{#if doc.frontMatter !== undefined && doc.frontMatter !== null}
			<Value
				value={doc.frontMatter}
				path={at('frontMatter')}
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
					/>
				</div>
			{:else if block.kind === 'table'}
				<MarkdownTable
					table={block}
					path={at('blocks', i, 'rows')}
				/>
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
				<MarkdownData
					{block}
					path={at('blocks', i, 'value')}
				/>
			{/if}
		{/each}
		{#if html.footnotes}
			<div class="text">
				<Markdown text={{ html: html.footnotes }} />
			</div>
		{/if}
	</div>
	{#if contents && article && wide && outline.shown}
		<MarkdownContents
			{headings}
			root={article}
			{rootOf}
			pathOf={headingPath}
			wide
		/>
	{/if}
</article>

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
			@media (width >= 48rem) {
				padding-inline: 0.625rem;
			}
		}
		.wide {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, max-content);
			gap: 2rem;
		}
		.body {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 1rem;
		}
		.text {
			max-width: 80ch;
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
		.wide > :global(.au-contents:has(.au-heading-list)) {
			width: 16rem;
		}
		@media print {
			.wide {
				display: flex;
			}
		}
	}
</style>
