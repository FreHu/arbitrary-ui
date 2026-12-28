<script lang="ts">
	// Names a markdown file's fenced block of data while Edit is on (MarkdownData): its fence's
	// name (` ```csv #sales `), which the aui file's options reach it by, `$.blocks.sales`. Enter or
	// leaving the field writes it; Esc puts back the name it had. Only what a name may hold is taken. One the
	// file can't take stays in the field, the reason under it.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { onDestroy, untrack } from 'svelte';
	import { samePath, type ValueEditing } from '../context';
	import { activeElement } from '../active-element';
	import { inBackground } from '../in-background';
	import { sayLost } from '../lost-edit';
	import { noteField, typedChanged } from '../open-fields';
	import { takeFocus } from '../take-focus';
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

	/** Says why the name typed last can't be the block's. */
	let problem = $state<string>();
	const problemId = $props.id();
	/** Holds the name on its way to the file. */
	let writing: Promise<string | undefined> | undefined;

	/** Notes the field as left, once it was noted as open. */
	let leaves: (() => void) | undefined;
	/** Takes the field as open on the block. */
	function start() {
		if (from) return;
		from = { edit: edit.started(), block, name };
		const notes = [
			edit.opened(write),
			noteField({
				ofText: true,
				changed: () => !!from && text.trim() !== from.name,
				text: () => text,
				finish: write
			})
		];
		leaves = () => notes.forEach((end) => end());
	}
	onDestroy(() => leaves?.());

	function close() {
		from = undefined;
		problem = undefined;
		leaves?.();
	}

	/**
	 * Writes the name typed, and tells whether it is the block's now: refused, the field takes the keyboard back and
	 * says why. It stays open while it has the keyboard, for the next name.
	 */
	async function write(): Promise<boolean> {
		if (writing) await writing;
		if (!from) return true;
		const to = text.trim();
		if (to !== from.name) {
			writing = from.edit.nameBlock(from.block, to);
			const wrong = await writing.finally(() => (writing = undefined));
			if (wrong !== undefined) {
				if (field) {
					problem = wrong;
					takeFocus(field);
				} else toast(wrong, undefined, { tone: 'error' });
				return false;
			}
			from = { edit: edit.started(), block, name: to };
		}
		if (activeElement() === field) return true;
		// Typed on before the host answered.
		if (text.trim() !== to) return write();
		close();
		return true;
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
		aria-invalid={problem !== undefined}
		aria-describedby={problem ? problemId : undefined}
		onfocus={start}
		oninput={() => {
			text = text.replace(/[^\p{L}\p{N}_-]/gu, '');
			problem = undefined;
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
				text = from?.name ?? name;
				problem = undefined;
				field?.blur();
			}
		}}
		onblur={() => inBackground(write())}
	/>
</label>
{#if problem}
	<span
		id={problemId}
		class="field-problem"
		role="alert"
	>
		{problem}
	</span>
{/if}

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
