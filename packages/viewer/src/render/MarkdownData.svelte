<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import type { MarkdownBlock } from '@arbitrary-ui/core/infer/markdown';
	import { hintAt, settings } from './context';
	import { markToolbarNote, ToolbarNote } from './toolbar-note.svelte';
	import Value from './Value.svelte';

	/**
	 * Renders a markdown file's fenced block of data (```json, ```yaml, ```csv…) as the data it
	 * holds, the way its tables render: an object as fields, a CSV as rows to sort and filter, with
	 * the table's Rows, Cards and Code above it. A block of base64 says what it was decoded to, at
	 * the end of that toolbar where there is one.
	 */
	let {
		block,
		path
	}: { block: Extract<MarkdownBlock, { kind: 'data' }>; path: Path } = $props();

	const s = settings();
	/** Names what base64 was decoded to: it is read only as JSON or CSV. */
	const decodedAs = $derived(block.lang === 'csv' ? 'csv' : 'json');
	/** Says what was decoded in the toolbar of the table or code shown for it; on a line of its own while there's none. */
	const note = new ToolbarNote(() =>
		block.decoded ? t('value.markdownDataDecoded', { lang: decodedAs }) : ''
	);
	markToolbarNote(note);
	/** Keeps a CSV a table at any size, one row included, as a markdown table stays one; a hint's `view` still wins. */
	const hint = $derived.by(() => {
		const given = hintAt(s, path);
		if (!block.table || (given?.view && given.view !== 'auto')) return given;
		return { ...given, view: 'table' as const };
	});
</script>

<div class="au-markdown-data data">
	{#if block.decoded && !note.placed}
		<span class="decoded">
			{t('value.markdownDataDecoded', { lang: decodedAs })}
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
