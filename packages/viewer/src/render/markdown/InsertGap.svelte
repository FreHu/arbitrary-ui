<script lang="ts">
	// Puts a new element down in a markdown file while Edit values is on: a line between two elements
	// that shows a + under the pointer or the keyboard, and a click there opens an empty field in its
	// place (ProseField), `/` listing the blocks. Leaving the field writes what was typed after
	// `after` (ValueEditing.insertProse); nothing is written for an empty field. MarkdownDocument puts
	// one after each block, prose-editing.ts after each element of text.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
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
	let draft = $state.raw<Draft>();
	let button = $state<HTMLButtonElement>();
</script>

{#if draft}
	<ProseField
		source=""
		caret={0}
		{draft}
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
