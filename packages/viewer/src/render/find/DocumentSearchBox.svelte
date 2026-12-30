<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from '../in-background';
	import { rootOf } from '../shadow';
	import { composing } from '../typing';
	import DocumentFindBox from './DocumentFindBox.svelte';
	import type { DocumentFind } from './document-find.svelte';
	import { findList } from './find-list.svelte';
	import FindResults from './FindResults.svelte';
	import type { OpenSearch } from './open-search.svelte';

	/** Shows a document's search once it is open: its box, and the list of what it found. */
	let {
		find,
		search,
		count,
		class: className = ''
	}: {
		find: DocumentFind;
		search: OpenSearch;
		/** Writes a count in the reader's numbers. */
		count: (n: number) => string;
		class?: string;
	} = $props();

	/** Holds its own id, so two documents on a page each name their list. */
	const results = $props.id();
	const close = () => inBackground(search.close());
	/** Goes into the list, as a menu's arrow does. */
	const intoList = () =>
		(search.input && rootOf(search.input))
			?.getElementById(results)
			?.querySelector<HTMLElement>('.au-find-current, .au-find-hit')
			?.focus();
</script>

<!-- Esc closes it from anywhere in it, the list of matches too. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class={className}
	role="search"
	onkeydown={(e) => {
		if (composing(e) || e.key !== 'Escape' || e.defaultPrevented) return;
		e.preventDefault();
		close();
	}}
>
	<DocumentFindBox
		{find}
		bind:input={search.input}
		label={t('find.placeholder')}
		{count}
		stoppable
		onescape={close}
		onclose={close}
		ondown={findList.shown ? intoList : undefined}
		controls={findList.shown && find.found?.hits.length ? results : undefined}
		list={{
			shown: findList.shown,
			toggle: () => (findList.shown = !findList.shown)
		}}
	>
		{#snippet below()}
			<FindResults
				{find}
				id={results}
			/>
		{/snippet}
	</DocumentFindBox>
</div>
