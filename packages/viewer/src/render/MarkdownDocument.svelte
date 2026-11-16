<script lang="ts">
	import type { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import { pathAttr, settings } from './context';
	import Markdown from './Markdown.svelte';
	import MarkdownTable from './MarkdownTable.svelte';
	import Value from './Value.svelte';

	/**
	 * A markdown file: its front matter as fields, then its text in order, each GFM table a table
	 * like any rows (sorting, filters, charts), the rest rendered. Text keeps a reading width.
	 */
	let { doc }: { doc: MarkdownDoc } = $props();

	const s = settings();
</script>

<article class="au-markdown-doc doc">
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
					text={block.text}
					definitions={block.definitions}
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
