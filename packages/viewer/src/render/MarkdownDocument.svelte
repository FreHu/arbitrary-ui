<script lang="ts">
	import {
		markdownDocHtml,
		type MarkdownDoc
	} from '@arbitrary-ui/core/infer/markdown';
	import { pathAttr, settings } from './context';
	import Markdown, { markdownOptions } from './Markdown.svelte';
	import MarkdownTable from './MarkdownTable.svelte';
	import Value from './Value.svelte';
	import { pageWebImages } from './web-images.svelte';
	import WebImagesOffer from './WebImagesOffer.svelte';

	/**
	 * A markdown file: its front matter as fields, then its text in order, each GFM table a table
	 * like any rows (sorting, filters, charts), the rest rendered, in one pass: references reach
	 * definitions across tables, and footnotes number through the file and list at its end. Text
	 * keeps a reading width.
	 */
	let { doc }: { doc: MarkdownDoc } = $props();

	const s = settings();
	const uid = $props.id();
	/** Its images from the web, counted over every piece of it, offered once. */
	const images = pageWebImages();
	const html = $derived(
		markdownDocHtml(doc, markdownOptions(s, `${uid}-`, images.shown))
	);
</script>

<article class="au-markdown-doc doc">
	<WebImagesOffer {images} />
	{#if doc.frontMatter !== undefined && doc.frontMatter !== null}
		<Value
			value={doc.frontMatter}
			path={['frontMatter']}
		/>
	{/if}
	{#each doc.blocks as block, i (i)}
		{#if block.kind === 'text'}
			<div
				class="text"
				data-path={pathAttr(s, ['blocks', i, 'text'])}
			>
				<Markdown
					text={{ html: html.blocks[i] ?? '' }}
					path={['blocks', i, 'text']}
				/>
			</div>
		{:else}
			<MarkdownTable
				table={block}
				path={['blocks', i, 'rows']}
			/>
		{/if}
	{/each}
	{#if html.footnotes}
		<div class="text">
			<Markdown text={{ html: html.footnotes }} />
		</div>
	{/if}
</article>

<style>
	@layer reset, base, components;
	@layer components {
		.doc {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 1rem;
		}
		.text {
			max-width: 80ch;
		}
	}
</style>
