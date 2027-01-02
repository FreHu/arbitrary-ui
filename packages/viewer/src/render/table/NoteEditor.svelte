<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { floating } from '../floating';
	import { sayLost } from '../lost-edit';
	import { composing } from '../typing';

	/**
	 * Writes a note on an item or a value, in a small popup where the menu was: Enter keeps it, Shift+Enter
	 * starts a new line, Esc leaves it as it was. Empty text, or Remove, takes the note away. A press
	 * outside keeps what was typed; closed any other way with it unkept, it offers to copy it.
	 */
	let {
		x,
		y,
		title,
		text,
		onsave,
		onremove,
		onclose
	}: {
		x: number;
		y: number;
		/** Says what the note is on: "Note on Salary of E17". */
		title: string;
		/** Holds the note as it is, empty for a new one. */
		text: string;
		onsave: (text: string) => void;
		/** Takes away what the note is on; unset, Remove shows for a note there is and empties it. */
		onremove?: () => void;
		onclose: () => void;
	} = $props();

	const started = untrack(() => text);
	let value = $state(started);
	/** Marks the note as kept, removed or dropped by the reader: nothing typed is left to lose. */
	let settled = false;
	const save = () => {
		settled = true;
		onsave(value);
	};
	const cancel = () => {
		settled = true;
		onclose();
	};
	// The page it was on went away under it: another document, another view.
	$effect(() => () => {
		if (!settled && value !== started)
			sayLost(value, undefined, t('notes.lost'));
	});
</script>

<!-- A reload or a closed tab would take the text without a word: the browser asks. -->
<svelte:window
	onbeforeunload={(e) => {
		if (value !== started) e.preventDefault();
	}}
/>

<div
	{@attach floating(() => ({
		x,
		y,
		onclose: cancel,
		onleave: () => (value === started ? cancel() : save()),
		focus: 'textarea'
	}))}
	class="au-note-editor popup menu"
	role="dialog"
	aria-label={title}
>
	<div class="title">{title}</div>
	<textarea
		class="form-control"
		rows="3"
		aria-label={title}
		bind:value
		onkeydown={(e) => {
			if (composing(e) || e.key !== 'Enter' || e.shiftKey) return;
			e.preventDefault();
			save();
		}}></textarea>
	<div class="buttons">
		{#if onremove || text}
			<button
				class="action"
				onclick={() => {
					settled = true;
					if (onremove) onremove();
					else onsave('');
				}}
			>
				{t('notes.remove')}
			</button>
		{/if}
		<button
			class="action done"
			onclick={save}
		>
			{t('common.done')}
		</button>
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.au-note-editor {
			display: flex;
			width: 20rem;
			flex-direction: column;
			gap: 0.5rem;
			padding: 0.75rem;
			font-size: var(--text-xs);
		}
		.title {
			font-weight: 600;
		}
		textarea {
			resize: vertical;
		}
		.buttons {
			display: flex;
			justify-content: flex-end;
			gap: 0.75rem;
		}
		.done {
			font-weight: 600;
		}
	}
</style>
