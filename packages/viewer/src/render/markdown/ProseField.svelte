<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from '../in-background';
	import type { Draft } from './prose-editing';

	/**
	 * Edits one element of a markdown file's text (a paragraph, a heading, a list) as its markdown, in
	 * its place on the page: opened by a click on it while Edit values is on (prose-editing.ts). Leaving
	 * the field or Ctrl+Enter writes the change; Esc puts the element back as it was. A change the file
	 * refuses keeps the field open, saying why. What is typed is kept in `draft`, for the field to open
	 * again with it when the page is rendered anew around it (the file changed elsewhere).
	 */
	let {
		source,
		caret,
		draft,
		note,
		focus = true,
		save,
		onclose
	}: {
		/** Holds the element's markdown as written in the file. */
		source: string;
		/** Holds where in the text the caret starts: where the element was clicked. */
		caret: number;
		/** Holds what is typed and where the caret is, and whether the field is writing or done. */
		draft: Draft;
		/** Says something the reader should know before writing, above the field. */
		note?: string;
		/** Takes the keyboard as it opens: not where it opens again while the reader types elsewhere. */
		focus?: boolean;
		/** Writes the markdown; resolves to why it wasn't, or undefined once written. */
		save: (to: string) => Promise<string | undefined>;
		/** Puts the element back: nothing more to write. */
		onclose: () => void;
	} = $props();

	// The field starts from the draft; the file's text later reaches it only by opening it again.
	// svelte-ignore state_referenced_locally
	let text = $state(draft.text);
	let problem = $state<string>();

	async function done() {
		// Closing it blurs it, which must not write again.
		if (draft.busy) return;
		draft.busy = true;
		problem = text === source ? undefined : await save(text);
		if (problem === undefined) onclose();
		else draft.busy = false;
	}

	/**
	 * Writes once the field is left, unless it left the page: the page rendered anew around it
	 * (prose-editing.ts keeps the draft) takes it away, which blurs it too.
	 */
	function left(e: FocusEvent & { currentTarget: HTMLTextAreaElement }) {
		const field = e.currentTarget;
		setTimeout(() => {
			if (!field.isConnected) return;
			draft.focused = false;
			inBackground(done());
		});
	}

	function typed(e: Event & { currentTarget: HTMLTextAreaElement }) {
		draft.text = e.currentTarget.value;
		draft.caret = e.currentTarget.selectionStart;
	}

	function keydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			draft.busy = true;
			onclose();
		} else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
			e.preventDefault();
			inBackground(done());
		}
	}

	/** Grows the field with its text, so the page around it doesn't scroll in a box. */
	function fit(node: HTMLTextAreaElement) {
		void text;
		node.style.height = 'auto';
		node.style.height = `${node.scrollHeight + 2}px`;
	}

	function start(node: HTMLTextAreaElement) {
		node.setSelectionRange(caret, caret);
		if (focus) node.focus({ preventScroll: true });
	}
</script>

<div class="au-prose-field">
	{#if note}
		<p
			class="note"
			role="status"
		>
			{note}
		</p>
	{/if}
	<textarea
		bind:value={text}
		aria-label={t('value.markdownEditField')}
		title={t('value.markdownEditHint')}
		spellcheck="true"
		oninput={typed}
		onfocus={() => (draft.focused = true)}
		onkeydown={keydown}
		onblur={left}
		{@attach fit}
		{@attach start}></textarea>
	{#if problem}
		<p
			class="problem"
			role="alert"
		>
			{problem}
		</p>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.au-prose-field {
			margin-block: 0.5rem;
		}
		textarea {
			display: block;
			box-sizing: border-box;
			width: 100%;
			padding: 0.375rem 0.5rem;
			overflow: hidden;
			resize: none;
			border: 1px solid var(--color-accent-line);
			border-radius: var(--radius-sm);
			background: var(--color-canvas);
			color: var(--color-ink);
			font-family: var(--font-mono);
			font-size: 0.9em;
			line-height: 1.5;
			&:focus-visible {
				outline: 2px solid var(--color-accent);
				outline-offset: 1px;
			}
		}
		.problem {
			margin-block: 0.25rem 0;
			color: var(--color-bad-ink);
			font-size: var(--text-sm);
		}
		.note {
			margin-block: 0 0.25rem;
			color: var(--color-muted);
			font-size: var(--text-sm);
		}
	}
</style>
