<script lang="ts">
	import { inBackground, startInBackground } from '../in-background';
	import { tooltip } from '../tooltip.svelte.ts';
	import DocumentSearchBox from './DocumentSearchBox.svelte';
	import { OpenSearch } from './open-search.svelte';
	import { untrack, type Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import IconSearch from '~icons/lucide/search';
	import { countFormatter } from '../context';
	import type { DocSource } from '../doc-source';
	import { DocumentFind, type FindScope } from './document-find.svelte';

	/**
	 * Searches every value of the document, wherever it sits: each value found is listed
	 * with where it is, and choosing one brings it into view. Ctrl+F (⌘F) opens it while the
	 * preview has focus, or nothing does; pressed again in the box, the browser's own find opens.
	 */
	let {
		value,
		source,
		scope,
		masks,
		onreveal,
		onfind,
		stallMs,
		tools,
		opener: hasOpener = true,
		opens
	}: {
		/** Adds more buttons for the document, in the corner before the opener. */
		tools?: Snippet;
		/** Shows its own button in the corner; off where the host shows one (and opens it with `opens`). */
		opener?: boolean;
		/** Each new one opens the search. */
		opens?: { seq: number };
		value: unknown;
		/** Holds text that parses to `value`, cheaper to hand to the worker (see DocSource). */
		source?: DocSource;
		/** Holds the part of the document `value` is, where it is one: matches are named by their paths in the document (FindScope). */
		scope?: FindScope;
		/** Tells whether masks cover any of its values (Searchable). */
		masks?: () => boolean;
		onreveal: (path: Path, occurrence: number) => void;
		/** Hands over the find it runs, for the preview to mark its words. */
		onfind?: (find: DocumentFind) => void;
		/** Sets how long a regular expression may hold the worker (see ValueSearch); for specs. */
		stallMs?: number;
	} = $props();

	const fmt = countFormatter();
	// svelte-ignore state_referenced_locally
	const find = new DocumentFind(stallMs);
	$effect(() => onfind?.(find));
	$effect(() => {
		const [v, src, sc, m] = [value, source, scope, masks];
		untrack(() => find.setDocument(v, sc ? undefined : src, sc, m));
	});
	$effect(() => {
		const c = find.current;
		if (c) untrack(() => onreveal(c.path, c.occurrence));
	});

	let box = $state<HTMLElement>();
	let opener = $state<HTMLButtonElement>();
	const search = new OpenSearch({
		box: () => box,
		opener: () => opener,
		// Focus in this preview, or on nothing and this the page's first preview.
		isMine: (box, focused) => {
			const root = box.closest('.au-root');
			return focused
				? !!root?.contains(focused)
				: document.querySelector('.au-root') === root;
		}
	});

	// Responds only to an ask made after it mounted: a document shown again keeps the host's last ask.
	let asked = untrack(() => opens?.seq);
	$effect(() => {
		const seq = opens?.seq;
		if (seq === undefined || seq === asked) return;
		asked = seq;
		untrack(() => inBackground(search.show()));
	});

	function onwindowkey(e: KeyboardEvent) {
		if (!search.asks(e)) return;
		e.preventDefault();
		inBackground(search.show());
	}
</script>

<svelte:window onkeydown={onwindowkey} />

<!-- Without buttons, a hidden box that only tells which preview this is. -->
<div
	bind:this={box}
	class={[
		'au-find-opener screen-only',
		(hasOpener || tools) && 'au-doc-tools corner-tools'
	]}
	hidden={!hasOpener && !tools}
>
	{@render tools?.()}
	{#if hasOpener}
		<button
			bind:this={opener}
			class={['code-tool opener', { open: search.open }]}
			onclick={startInBackground(() => search.show())}
			aria-label={t('find.open')}
			{@attach tooltip(() => t('find.openTitle'))}
		>
			<IconSearch
				class="icon"
				aria-hidden="true"
			/>
		</button>
	{/if}
</div>
<!-- Open, the search has no height of its own: it lies over the line of buttons it opened from,
     and stays at the top as the document scrolls. A sibling of the document, not inside the
     buttons' box, as sticky holds only within its parent. -->
{#if search.open}
	<div class="au-find find screen-only">
		<DocumentSearchBox
			{find}
			{search}
			count={fmt}
			class="find-panel panel"
		/>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.opener.open {
			visibility: hidden;
		}
		/* No height of its own: the bar lies over the corner's buttons it opened from, until it closes. About
		   a row tall, so it stops short of what the document shows under its toolbar (a table's headings). */
		.find {
			position: sticky;
			top: 0;
			z-index: 40;
			display: flex;
			height: 0;
			align-items: flex-start;
			justify-content: flex-end;
		}
		.find > :global(.panel) {
			width: min(32rem, 100%);
			padding: 0.125rem 0.25rem;
		}
	}
</style>
