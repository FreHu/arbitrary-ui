<script lang="ts">
	// Names a markdown file's fenced block of data while Edit is on (MarkdownData): its fence's
	// name (` ```csv #sales `), which the aui file's options reach it by, `$.blocks.sales`. Enter or
	// leaving the field writes it; Esc puts back the name it had. Only what a name may hold is taken.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { onDestroy, untrack } from 'svelte';
	import { samePath, type ValueEditing } from '../context';
	import { inBackground } from '../in-background';
	import { sayLost } from '../lost-edit';
	import { noteField, typedChanged } from '../open-fields';
	import { toast } from '../toast';
	import { composing } from '../typing';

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
	/** Holds the editing of the text a name is being typed on, and the block's place in it. */
	let from: { edit: ValueEditing; block: Path; name: string } | undefined;
	// A name written elsewhere (Ctrl+Z, the file changed) shows, unless one is being typed: that stays with its
	// block, and goes where another block is here now.
	$effect(() => {
		const now = name;
		const here = block;
		const at = from?.edit.now(from.block);
		if (from && at && samePath(at, here)) return;
		untrack(() => {
			if (from && text !== from.name) sayLost(text, field);
			from = undefined;
			text = now;
		});
	});

	/** Notes the field as left, once it was noted as open. */
	let leaves: (() => void) | undefined;
	/** Takes the field as open on the block, whose fence gives `has` or is about to. */
	function start(has = name) {
		from = { edit: edit.started(), block, name: has };
		// Refused, the name goes back to the one it had, and a message says why: nothing stays open.
		const notes = [
			edit.opened(() => write().then(() => true)),
			noteField({
				ofText: true,
				changed: () => !!from && text.trim() !== from.name,
				text: () => text,
				finish: async (stay) => {
					const to = text.trim();
					const written = write();
					// Open again at once: what is typed before the host answers is the next name.
					if (stay && field?.matches(':focus')) start(to);
					await written;
					return true;
				}
			})
		];
		leaves = () => notes.forEach((end) => end());
	}
	onDestroy(() => leaves?.());

	/** Has the field that is open told from the name `has`. */
	function reopened(has: string) {
		if (from) from.name = has;
	}

	async function write() {
		const to = text.trim();
		const started = from;
		from = undefined;
		leaves?.();
		if (!started || to === started.name) return;
		const problem = await started.edit.nameBlock(started.block, to);
		if (problem === undefined) return;
		// Open again since (finish), it is still the block's old name.
		reopened(name);
		if (text.trim() === to) text = name;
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
		placeholder={t('common.name')}
		aria-label={t('common.name')}
		onfocus={() => start()}
		oninput={() => {
			text = text.replace(/[^\p{L}\p{N}_-]/gu, '');
			typedChanged();
		}}
		onkeydown={(e) => {
			if (composing(e)) return;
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
