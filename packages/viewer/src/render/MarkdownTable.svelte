<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import type { MarkdownBlock } from '@arbitrary-ui/core/infer/markdown';
	import { markCellMarkup } from './context';
	import Value from './Value.svelte';

	/**
	 * A markdown file's table: rows of the text its cells show, for sorting and filtering, and
	 * each cell written with markup rendering it.
	 */
	let {
		table,
		path
	}: { table: Extract<MarkdownBlock, { kind: 'table' }>; path: Path } =
		$props();

	markCellMarkup(() => table.markup);
</script>

<Value
	value={table.rows}
	{path}
/>
