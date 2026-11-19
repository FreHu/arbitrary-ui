<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { DOCUMENT_VIEWS, VIEW_LABEL, type DocumentView } from './views';

	/** Picks how a host without panes shows the document: preview, outline or structure. */
	let {
		view = $bindable(),
		class: selectClass = ''
	}: {
		view: DocumentView;
		/** Sets the select's classes, to match the host's other buttons. */
		class?: string;
	} = $props();
</script>

<select
	bind:value={view}
	class={selectClass}
	aria-label={t('document.showAs')}
>
	{#each DOCUMENT_VIEWS as v (v)}
		<option value={v}>{t(VIEW_LABEL[v])}</option>
	{/each}
</select>
