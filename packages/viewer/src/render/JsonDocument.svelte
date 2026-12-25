<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
	import { isOpenApi } from '@arbitrary-ui/core/infer/formats/openapi';
	import { markNotInPlace, markOpenApi } from './context';
	import Value from './Value.svelte';

	/**
	 * Renders JSON carried in a string: a document of its own, so whether it is OpenAPI is its own
	 * question (a database row holding an API's spec), not the outer document's.
	 */
	let {
		value,
		key,
		path,
		fieldOptions,
		depth,
		indexes
	}: {
		value: unknown;
		key?: string;
		path?: Path;
		fieldOptions?: FieldOptions;
		depth: number;
		/** Passes on to Value. */
		indexes?: boolean;
	} = $props();

	markOpenApi(() => isOpenApi(value));
	markNotInPlace({ why: () => t('table.editNested') });
</script>

<Value
	{value}
	{key}
	{path}
	{fieldOptions}
	{depth}
	{indexes}
/>
