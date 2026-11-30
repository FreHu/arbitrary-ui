<script lang="ts">
	import {
		markdownDocHtml,
		type MarkdownDoc
	} from '@arbitrary-ui/core/infer/markdown';
	import { pathAttr, settings } from './context';
	import Markdown, { markdownOptions } from './Markdown.svelte';
	import MarkdownContents from './MarkdownContents.svelte';
	import { hasContents } from './markdown-contents';
	import { outline } from './outline-shown.svelte';
	import MarkdownData from './MarkdownData.svelte';
	import MarkdownEmbed from './MarkdownEmbed.svelte';
	import MarkdownTable from './MarkdownTable.svelte';
	import Value from './Value.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { enclosingWebImages, pageWebImages } from './web-images.svelte';
	import WebImagesOffer from './WebImagesOffer.svelte';

	/**
	 * Renders a markdown file: its front matter as fields, then its text in order, each GFM table a table
	 * like any rows (sorting, filters, charts), each fenced block of data (JSON, YAML, CSV, XML, logs) as its data
	 * (MarkdownData), the rest rendered, in one pass: references reach
	 * definitions across tables, and footnotes number through the file and list at its end. Text
	 * keeps a reading width. A document with a few headings has an outline of them, beside the
	 * text or above it (MarkdownContents). A link that embeds a file beside it shows that file
	 * (MarkdownEmbed); in a file shown that way (`embedded`), it stays a link.
	 */
	let {
		doc,
		path = [],
		embedded = false
	}: {
		doc: MarkdownDoc;
		/** Holds where the document sits: nothing for the page's own, the embed's place for a file it embeds. */
		path?: Path;
		/** Marks a markdown file another embeds: no outline of its own, and its own embeds stay links. */
		embedded?: boolean;
	} = $props();

	const s = settings();
	const uid = $props.id();
	/** Holds its images from the web, counted over every piece of it, offered once: the enclosing page's offer for an embedded file. */
	// A document is embedded or not for its whole life: contexts are read once.
	// svelte-ignore state_referenced_locally
	const enclosing = embedded ? enclosingWebImages() : undefined;
	const images = enclosing ?? pageWebImages();
	const html = $derived(
		markdownDocHtml(doc, markdownOptions(s, `${uid}-`, images.shown))
	);
	const contents = $derived(!embedded && hasContents(doc));
	const at = (...rest: Path) => [...path, ...rest];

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
			{doc}
			root={article}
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
				<!-- The outline finds a heading's block by its number: an embedded file's would be found in its place. -->
				<div
					class="text"
					data-block={embedded ? undefined : i}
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
				/>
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
			{doc}
			root={article}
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
