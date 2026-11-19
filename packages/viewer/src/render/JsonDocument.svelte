<script lang="ts">
	import type { Hint, Path } from '@arbitrary-ui/core/infer/hints';
	import { isOpenApi } from '@arbitrary-ui/core/infer/openapi';
	import { markOpenApi } from './context';
	import Value from './Value.svelte';

	/**
	 * Renders JSON carried in a string: a document of its own, so whether it is OpenAPI is its own
	 * question (a database row holding an API's spec), not the outer document's.
	 */
	let {
		value,
		key,
		path,
		hint,
		depth,
		indexes
	}: {
		value: unknown;
		key?: string;
		path?: Path;
		hint?: Hint;
		depth: number;
		/** Passes on to Value. */
		indexes?: boolean;
	} = $props();

	markOpenApi(() => isOpenApi(value));
</script>

<Value
	{value}
	{key}
	{path}
	{hint}
	{depth}
	{indexes}
/>
