<script
	lang="ts"
	module
>
	import type { ValueEditing as Editing } from '../context';
	import type { Draft as KeptDraft } from './prose-editing';

	/**
	 * Keeps what was typed in a field whose page rendered anew around it (the file changed elsewhere),
	 * by the document's edits (one per document, so another file never gets it) and the field's place:
	 * the place's field opens again with it, as prose-editing.ts keeps an element's.
	 */
	const kept = new WeakMap<Editing, Map<string, KeptDraft>>();
	const keptFor = (edit: Editing) => {
		let mine = kept.get(edit);
		if (!mine) kept.set(edit, (mine = new Map()));
		return mine;
	};
</script>

<script lang="ts">
	// Puts a new element down in a markdown file while Edit values is on: a line between two elements
	// that shows a + under the pointer or the keyboard, and a click there opens an empty field in its
	// place (ProseField), `/` listing the blocks. Leaving the field writes what was typed after
	// `after` (ValueEditing.insertProse); nothing is written for an empty field. MarkdownDocument puts
	// one after each block and before the first, prose-editing.ts after each element of text.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { untrack } from 'svelte';
	import IconBlocks from '~icons/lucide/layout-grid';
	import IconPlus from '~icons/lucide/plus';
	import type { ValueEditing } from '../context';
	import ProseField from './ProseField.svelte';
	import type { Draft } from './prose-editing';

	let {
		after,
		edit,
		shown = false
	}: {
		after: Path;
		edit: ValueEditing;
		/** Shows the button with its words at all times: where there is nothing else to click, an empty file. */
		shown?: boolean;
	} = $props();

	/**
	 * Holds what is typed while the field is open; none while it's closed. Raw, as prose-editing.ts
	 * hands a field its draft: the field writes into it, which nothing here follows.
	 */
	let draft = $state.raw<Draft | undefined>(
		untrack(() => {
			const mine = keptFor(edit);
			const was = mine.get(stringify(after));
			mine.delete(stringify(after));
			return was && { ...was, busy: false };
		})
	);
	let button = $state<HTMLButtonElement>();

	// Typed and not yet written as the page renders anew: kept for the field at this place, and marked
	// busy, as the field's blur on leaving the page mustn't write it.
	$effect(() => () => {
		if (!draft || draft.busy || !draft.text.trim()) return;
		keptFor(edit).set(stringify(after), { ...draft });
		draft.busy = true;
	});
</script>

{#if draft}
	<ProseField
		source=""
		caret={0}
		{draft}
		focus={draft.focused}
		placeholder={t('value.markdownInsertPlaceholder')}
		save={(to) => edit.insertProse(after, to)}
		onclose={() => {
			draft = undefined;
			button?.focus({ preventScroll: true });
		}}
	/>
{:else}
	<div
		class="au-prose-insert"
		class:shown
	>
		<button
			bind:this={button}
			type="button"
			aria-label={shown ? undefined : t('value.markdownInsert')}
			title={t('value.markdownInsertHint')}
			onclick={() =>
				(draft = { text: '', caret: 0, busy: false, focused: true })}
		>
			<IconPlus aria-hidden="true" />
			{#if shown}{t('value.markdownInsert')}{/if}
		</button>
		{#if shown}
			<!-- The blocks `/` lists, there to see where nothing else is: the field opens on a `/`. -->
			<button
				type="button"
				onclick={() =>
					(draft = { text: '/', caret: 1, busy: false, focused: true })}
			>
				<IconBlocks aria-hidden="true" />
				{t('value.markdownInsertBlock')}
			</button>
		{/if}
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		/* Takes no room: the margins around it meet through it, so nothing moves as it is added. Its
		   button lies over the gap, a line and a + showing only under the pointer or the keyboard. */
		.au-prose-insert {
			position: relative;
			height: 0;
		}
		button {
			position: absolute;
			inset-inline: 0;
			top: -0.6rem;
			height: 1.2rem;
			display: flex;
			align-items: center;
			padding: 0;
			border: none;
			background: none;
			color: var(--color-accent);
			cursor: pointer;
			opacity: 0;
			&::after {
				content: '';
				flex: 1;
				height: 1px;
				margin-inline-start: 0.25rem;
				background: currentColor;
			}
			&:hover,
			&:focus-visible {
				opacity: 1;
				outline: none;
			}
			:global(svg) {
				flex: none;
				width: 1rem;
				height: 1rem;
				border-radius: 50%;
				background: var(--color-canvas);
			}
		}
		/* In an empty file: a button in the flow, its words beside the +, no line. */
		.shown {
			height: auto;
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem 1rem;
			button {
				position: static;
				height: auto;
				gap: 0.25rem;
				opacity: 1;
				&::after {
					content: none;
				}
			}
		}
	}
</style>
