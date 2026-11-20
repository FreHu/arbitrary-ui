<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import type { MarkdownBlock } from '@arbitrary-ui/core/infer/markdown';
	import { hintAt, settings } from './context';
	import Value from './Value.svelte';

	/**
	 * Renders a markdown file's fenced block of data (```json, ```csv) as the data it holds, the way its
	 * tables render: a JSON object as fields, a CSV as rows to sort and filter, with the table's Show
	 * as code for its text. A block of base64 says what it was decoded to.
	 */
	let {
		block,
		path
	}: { block: Extract<MarkdownBlock, { kind: 'data' }>; path: Path } = $props();

	const s = settings();
	/** Keeps a CSV a table at any size, one row included, as a markdown table stays one; a hint's `view` still wins. */
	const hint = $derived.by(() => {
		const given = hintAt(s, path);
		if (!block.table || (given?.view && given.view !== 'auto')) return given;
		return { ...given, view: 'table' as const };
	});
</script>

<div class="au-markdown-data data">
	{#if block.decoded}
		<span class="decoded">
			{t('value.markdownDataDecoded', { lang: block.lang })}
		</span>
	{/if}
	<Value
		value={block.value}
		{path}
		{hint}
	/>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.data {
			display: flex;
			min-width: 0;
			flex-direction: column;
			gap: 0.5rem;
		}
		/* A note on what was decoded, at the end of its line over the data. */
		.decoded {
			align-self: flex-end;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
	}
</style>
