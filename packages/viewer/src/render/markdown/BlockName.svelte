<script lang="ts">
	// Names a markdown file's fenced block of data while Edit values is on (MarkdownData): its fence's
	// name (` ```csv #sales `), which the aui file's options reach it by, `$.blocks.sales`. Enter or
	// leaving the field writes it; Esc puts back the name it had. Only what a name may hold is taken.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { untrack } from 'svelte';
	import type { ValueEditing } from '../context';
	import { inBackground } from '../in-background';
	import { toast } from '../toast';

	let {
		name = '',
		block,
		edit
	}: {
		/** Holds the name the fence gives the block, empty where it gives none. */
		name?: string;
		/** Holds where the block is: `['blocks', 3, 'value']`. */
		block: Path;
		edit: ValueEditing;
	} = $props();

	let text = $state(untrack(() => name));
	let field = $state<HTMLInputElement>();
	// A name written elsewhere (Ctrl+Z, the file changed) shows, unless one is being typed.
	$effect(() => {
		const now = name;
		if (field !== document.activeElement) text = now;
	});

	async function write() {
		const to = text.trim();
		if (to === name) return;
		const problem = await edit.nameBlock(block, to);
		if (problem === undefined) return;
		text = name;
		toast(problem, field, { tone: 'error' });
	}
</script>

<label
	class="quiet-field name"
	title={t('value.markdownBlockNameHint')}
>
	<span aria-hidden="true">#</span>
	<input
		bind:this={field}
		bind:value={text}
		spellcheck="false"
		placeholder={t('value.markdownBlockName')}
		aria-label={t('value.markdownBlockName')}
		oninput={() => (text = text.replace(/[^\p{L}\p{N}_-]/gu, ''))}
		onkeydown={(e) => {
			if (e.key === 'Enter') {
				e.preventDefault();
				field?.blur();
			} else if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				text = name;
				field?.blur();
			}
		}}
		onblur={() => inBackground(write())}
	/>
</label>

<style>
	@layer reset, base, components;
	@layer components {
		/* Over the block's start, `#` and the name, as a fence writes it. */
		.name {
			align-self: flex-start;
			display: inline-flex;
			align-items: baseline;
			gap: 0.1em;
		}
		input {
			field-sizing: content;
			min-width: 4ch;
			padding: 0;
			border: none;
			background: transparent;
			color: inherit;
			font: inherit;
			outline: none;
			/* Dimmer than a name: it is no name of the block's. */
			&::placeholder {
				color: inherit;
				opacity: 0.5;
				font-style: italic;
			}
		}
	}
</style>
