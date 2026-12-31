<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { TextRange } from '@arbitrary-ui/core/infer/locate';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { altClickedValue, valueAt } from '../source';
	import { cursorCell } from '../render/table/cursor-cell';
	import type { DocumentRead } from './read';
	import type { ViewEdits } from './view-edits.svelte';
	import { composing, typingIn } from '../render/typing';

	/**
	 * Holds a document's views, the same in every host: faded while its text doesn't read, made anew
	 * on Discard, a line saying so when there is nothing to show, and an Alt+click on a value handed
	 * to the host with where it sits in the text.
	 */
	let {
		read,
		text,
		edits,
		onaltclick,
		class: cls = '',
		empty,
		head,
		children
	}: {
		read: DocumentRead;
		/** Holds the text as the host has it now, where an Alt+clicked value is found. */
		text: string;
		edits?: ViewEdits;
		/**
		 * Receives an Alt+click on a value: its path in the document, where it sits in `text` (unset
		 * for a value the text doesn't have), this box (`from`) and the element clicked. Unset, the click does
		 * nothing.
		 */
		onaltclick?: (
			hit: { path: Path; range: TextRange | undefined },
			from: Element,
			target: Element
		) => void;
		class?: string;
		/** Renders while there is no document; unset, a line saying the text is empty, unless the strip above says why it doesn't read. */
		empty?: Snippet;
		/** Renders first, whether or not there is a document (the file's name, for paper). */
		head?: Snippet;
		children: Snippet;
	} = $props();

	function altClick(e: MouseEvent) {
		if (!onaltclick) return;
		const hit = altClickedValue(e, text, read.format, read.value, read.reading);
		if (!hit) return;
		e.preventDefault();
		e.stopPropagation();
		onaltclick(hit, e.currentTarget as Element, e.target as Element);
	}

	/**
	 * Does from the keys what Alt+click does: Alt+Enter on a table's cursor cell, or on a value's link
	 * or button. The Structure pane and the outline take their own keys.
	 */
	function altEnter(e: KeyboardEvent) {
		if (!onaltclick || composing(e) || e.key !== 'Enter' || !e.altKey) return;
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		// A field's own: a new line in a long text.
		if (typingIn(e)) return;
		const from = e.target as Element;
		if (from.closest('[role=application], [role=tree]')) return;
		const at = from.matches('[role=grid]') ? cursorCell(from) : from;
		if (!at) return;
		const hit = valueAt(at, text, read.format, read.value, read.reading);
		if (!hit) return;
		e.preventDefault();
		e.stopPropagation();
		onaltclick(hit, e.currentTarget as Element, at);
	}
</script>

<!-- Listens for Alt+click and Alt+Enter on the values inside. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class={[cls, { stale: read.error }]}
	onclickcapture={altClick}
	onkeydowncapture={altEnter}
>
	{@render head?.()}
	{#if read.hasValue}
		{#key edits?.run}
			{@render children()}
		{/key}
	{:else if read.checking}
		<!-- A long markdown text is being timed: it shows in a moment, and it isn't empty. -->
	{:else if empty}
		{@render empty()}
	{:else if !read.error}
		<p class="au-empty">{t('app.noDocument')}</p>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* Shows the last good rendering, while the text doesn't read. */
		.stale {
			opacity: 0.5;
		}
		.au-empty {
			padding: 1rem;
			color: var(--color-muted);
		}
	}
</style>
