<script lang="ts">
	/** An empty list or object, as written, like "" and null: [] and {}. */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	let { list }: { list: boolean } = $props();
</script>

<span
	class="au-empty"
	title={list ? t('value.emptyList') : t('value.emptyObject')}
>
	{list ? '[]' : '{}'}
</span>
