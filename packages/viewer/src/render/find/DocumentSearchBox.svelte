<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { PICKS, picks } from '../picks.svelte';
	import { inBackground } from '../in-background';
	import { rootOf } from '../shadow';
	import { composing } from '../typing';
	import DocumentFindBox from './DocumentFindBox.svelte';
	import type { DocumentFind } from './document-find.svelte';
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

	const kept = picks();
	/**
	 * Tells whether the bar lists its matches under the box. Off, the default, it only steps through them, as a
	 * find bar elsewhere does. One choice for every document.
	 */
	const listed = $derived(kept.get(PICKS.findList) === 'on');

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
		ondown={listed ? intoList : undefined}
		controls={listed && find.found?.hits.length ? results : undefined}
		list={{
			shown: listed,
			toggle: () => kept.set(PICKS.findList, listed ? 'off' : 'on')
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
