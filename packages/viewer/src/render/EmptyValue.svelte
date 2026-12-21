<script lang="ts">
	import { tooltip } from './tooltip.svelte.ts';
	/** Shows an empty list or object, as written, like "" and null: [] and {}. */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	let { list }: { list: boolean } = $props();
</script>

<span
	class="au-empty"
	{@attach tooltip(() =>
		list ? t('value.emptyList') : t('value.emptyObject')
	)}
>
	{list ? '[]' : '{}'}
</span>
