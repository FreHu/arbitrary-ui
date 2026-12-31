<!-- Preview / Structure switch (both need full room, so neither is a panel). -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	let {
		page,
		onpick,
		hidden
	}: {
		page: 'preview' | 'structure' | undefined;
		onpick: (page: 'preview' | 'structure') => void;
		hidden: boolean;
	} = $props();
</script>

<div
	class="page-switch button-group"
	role="group"
	aria-label={t('app.pageShows')}
	{hidden}
>
	<button
		class="small-label reach"
		aria-pressed={page === 'preview'}
		onclick={() => onpick('preview')}
	>
		{t('app.preview')}
	</button>
	<button
		class="small-label reach"
		aria-pressed={page === 'structure'}
		onclick={() => onpick('structure')}
	>
		{t('common.structure')}
	</button>
</div>
