<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { MarkdownBlock } from '@arbitrary-ui/core/infer/markdown';
	import { optionsAt, markCellMarkup, settings } from '../context';
	import Value from '../Value.svelte';

	/**
	 * Renders a markdown file's table: rows of the text its cells show, for sorting and filtering, and
	 * each cell written with markup rendering it. It stays a table at any size, one row included:
	 * the writer drew one. An option's `view` still wins.
	 */
	let {
		table,
		path
	}: { table: Extract<MarkdownBlock, { kind: 'table' }>; path: Path } =
		$props();

	markCellMarkup(() => table.markup);
	const s = settings();
	const fieldOptions = $derived.by(() => {
		const given = optionsAt(s, path);
		return given?.view && given.view !== 'auto'
			? given
			: { ...given, view: 'table' as const };
	});
</script>

<Value
	value={table.rows}
	{path}
	{fieldOptions}
/>
