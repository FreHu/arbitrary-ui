<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { floating } from '../floating';

	/**
	 * Writes a note on an item or a value, in a small popup where the menu was: Enter keeps it, Shift+Enter
	 * starts a new line, Esc leaves it as it was. Empty text, or Remove, takes the note away.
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

	let value = $state(untrack(() => text));
</script>

<div
	{@attach floating(() => ({ x, y, onclose, focus: 'textarea' }))}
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
			if (e.key !== 'Enter' || e.shiftKey) return;
			e.preventDefault();
			onsave(value);
		}}></textarea>
	<div class="buttons">
		{#if onremove || text}
			<button
				class="action"
				onclick={() => (onremove ? onremove() : onsave(''))}
			>
				{t('notes.remove')}
			</button>
		{/if}
		<button
			class="action done"
			onclick={() => onsave(value)}
		>
			{t('notes.done')}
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
