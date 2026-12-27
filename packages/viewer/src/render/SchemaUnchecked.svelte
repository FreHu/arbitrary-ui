<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { reasonOf } from '@arbitrary-ui/core/infer/guards';
	import type { SchemaCheck } from './schema-check.svelte';

	/** Says why data couldn't be checked against its schema: without it, nothing marked would read as clean. */
	let { unchecked }: { unchecked: SchemaCheck['unchecked'] } = $props();
</script>

{#if unchecked}
	<p class="au-schema-unchecked note error">
		{unchecked === 'lost'
			? t('schemaUnchecked.lost')
			: t('schemaUnchecked.reason', { message: reasonOf(unchecked.reason) })}
	</p>
{/if}
