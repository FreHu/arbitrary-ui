<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from '../in-background';

	/**
	 * Edits one element of a markdown file's text (a paragraph, a heading, a list) as its markdown, in
	 * its place on the page: opened by a click on it while Edit values is on (prose-editing.ts). Leaving
	 * the field or Ctrl+Enter writes the change; Esc puts the element back as it was. A change the file
	 * refuses keeps the field open, saying why.
	 */
	let {
		source,
		caret,
		save,
		onclose
	}: {
		/** Holds the element's markdown as written in the file. */
		source: string;
		/** Holds where in `source` the caret starts: where the element was clicked. */
		caret: number;
		/** Writes the markdown; resolves to why it wasn't, or undefined once written. */
		save: (to: string) => Promise<string | undefined>;
		/** Puts the element back: nothing more to write. */
		onclose: () => void;
	} = $props();

	// The field starts from what was clicked; the file's text later reaches it only by opening it again.
	// svelte-ignore state_referenced_locally
	let text = $state(source);
	let problem = $state<string>();
	/** Says the field is writing, or is done: closing it blurs it, which must not write again. */
	let busy = false;

	async function done() {
		if (busy) return;
		busy = true;
		problem = text === source ? undefined : await save(text);
		if (problem === undefined) onclose();
		else busy = false;
	}

	function keydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			busy = true;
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
		node.focus({ preventScroll: true });
		node.setSelectionRange(caret, caret);
	}
</script>

<div class="au-prose-field">
	<textarea
		bind:value={text}
		aria-label={t('value.markdownEditField')}
		title={t('value.markdownEditHint')}
		spellcheck="true"
		onkeydown={keydown}
		onblur={() => inBackground(done())}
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
	}
</style>
