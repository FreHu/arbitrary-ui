<!-- Shows what the page shows, the preview or the structure: both need the room, so neither is a panel. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import './segments.css';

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
	class="page-switch"
	role="group"
	aria-label={t('app.pageShows')}
	{hidden}
>
	<button
		class="segment small-label"
		aria-pressed={page === 'preview'}
		onclick={() => onpick('preview')}
	>
		{t('app.preview')}
	</button>
	<button
		class="segment small-label"
		aria-pressed={page === 'structure'}
		onclick={() => onpick('structure')}
	>
		{t('app.paneStructure')}
	</button>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.page-switch {
			display: flex;
		}
	}
</style>
