<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { MarkdownBlock } from '@arbitrary-ui/core/infer/markdown';
	import { readied } from '@arbitrary-ui/core/infer/as-shown';
	import {
		optionsAt,
		setSettings,
		settings,
		withOwnDocument
	} from '../context';
	import { markToolbarNote, ToolbarNote } from '../toolbar-note.svelte';
	import Value from '../Value.svelte';
	import BlockName from './BlockName.svelte';

	/**
	 * Renders a markdown file's fenced block of data (```json, ```yaml, ```csv…) as the data it
	 * holds, as the file would show on its own: wrappers unwrapped (GraphQL connections, .NET
	 * `$values`), its `$ref`s resolved within it. Laid out the way its tables render: an object as
	 * fields, a CSV as rows to sort and filter, with the table's Rows, Cards and Code above it. A
	 * block of base64 says what it was decoded to, at the end of that toolbar where there is one.
	 */
	let {
		block,
		path
	}: { block: Extract<MarkdownBlock, { kind: 'data' }>; path: Path } = $props();

	const s = settings();
	/** Holds the block read as a document of its own, as Preview reads a file. */
	const doc = $derived(readied(block.value));
	setSettings(withOwnDocument(s, () => doc));
	/** Names what base64 was decoded to: it is read only as JSON or CSV. */
	const decodedAs = $derived(block.lang === 'csv' ? 'csv' : 'json');
	/** Says what was decoded in the toolbar of the table or code shown for it; on a line of its own while there's none. */
	const note = new ToolbarNote(() =>
		block.decoded ? t('value.markdownDataDecoded', { lang: decodedAs }) : ''
	);
	markToolbarNote(note);
	/**
	 * Tells whether the block's fence takes a name here: editing on, a block of the page's own file
	 * (not one it embeds), whose fence names its language (base64 decoded names none to name it by).
	 */
	const nameable = $derived(
		!!s.edit?.on && path[0] === 'blocks' && !block.decoded
	);
	/** Keeps a CSV a table at any size, one row included, as a markdown table stays one; an option's `view` still wins. */
	const fieldOptions = $derived.by(() => {
		const given = optionsAt(s, path);
		if (!block.table || (given?.view && given.view !== 'auto')) return given;
		return { ...given, view: 'table' as const };
	});
</script>

<div class="au-markdown-data data">
	{#if nameable && s.edit}
		<BlockName
			name={block.name}
			block={path}
			edit={s.edit}
		/>
	{/if}
	{#if block.decoded && !note.placed}
		<span class="decoded">
			{t('value.markdownDataDecoded', { lang: decodedAs })}
		</span>
	{/if}
	<Value
		value={doc.value}
		{path}
		{fieldOptions}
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
