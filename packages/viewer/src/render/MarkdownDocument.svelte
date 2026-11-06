<script lang="ts">
	import type { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import Markdown from './Markdown.svelte';
	import MarkdownTable from './MarkdownTable.svelte';
	import Value from './Value.svelte';

	/**
	 * A markdown file: its front matter as fields, then its text in order, each GFM table a table
	 * like any rows (sorting, filters, charts), the rest rendered. Text keeps a reading width.
	 */
	let { doc }: { doc: MarkdownDoc } = $props();
</script>

<article class="au-markdown-doc flex min-w-0 flex-col gap-4">
	{#if doc.frontMatter !== undefined && doc.frontMatter !== null}
		<Value
			value={doc.frontMatter}
			path={['frontMatter']}
		/>
	{/if}
	{#each doc.blocks as block, i (i)}
		{#if block.kind === 'text'}
			<div class="max-w-[80ch]">
				<Markdown text={block.text} />
			</div>
		{:else}
			<MarkdownTable
				table={block}
				path={['blocks', i]}
			/>
		{/if}
	{/each}
</article>
