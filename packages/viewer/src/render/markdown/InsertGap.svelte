<script lang="ts">
	// Puts a new element down in a markdown file while Edit is on: a line between two elements
	// that shows a + under the pointer or the keyboard, and a click there opens an empty field in its
	// place (ProseField), `/` listing the blocks. Leaving the field writes what was typed after
	// `after` (ValueEditing.insertProse); nothing is written for an empty field. MarkdownDocument puts
	// one after each block and before the first, prose-editing.ts after each element of text.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { tick, untrack } from 'svelte';
	import IconBlocks from '~icons/lucide/layout-grid';
	import IconPlus from '~icons/lucide/plus';
	import { samePath, type ValueEditing } from '../context';
	import { liveWrites } from '../as-typed';
	import { inBackground } from '../in-background';
	import { takeFocus } from '../take-focus';
	import { claimDrafts, keepDraft, openNext } from './kept-drafts';
	import { keepKeyboard, letKeyboardGo } from './keyboard-back';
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
	/** Holds the editing the field was opened with, and its place in that text. */
	let from = $state.raw<{ edit: ValueEditing; at: Path }>();
	let button = $state<HTMLButtonElement>();

	function open(text: string) {
		const place = { edit: edit.started(), at: after };
		const next = { text, caret: text.length, busy: false, focused: true };
		if (edit.typing) {
			openNext(edit, { kind: 'gap', ...place, draft: next, typed: false });
			return;
		}
		from = place;
		draft = next;
	}

	function save(to: string) {
		// A slash alone only asked for the blocks: there is nothing to write.
		if (to.trim() === '/' || !from) return Promise.resolve(undefined);
		if (draft?.focused)
			keepKeyboard(edit, { from: from.edit, at: from.at, after: true });
		else letKeyboardGo(edit);
		return from.edit.insertProse(from.at, to);
	}

	// Typed and not yet written, or about to be typed in, as the page renders anew: kept for the field at this
	// place, wherever that is then, and marked busy, as the field's blur on leaving the page mustn't write it.
	$effect(() => {
		const here = after;
		const unclaim = claimDrafts(edit, ({ kind, ...kept }, now) => {
			if (kind !== 'gap' || draft || !samePath(now, here)) return false;
			from = kept;
			draft = { ...kept.draft, busy: false };
			return true;
		});
		return () => {
			unclaim();
			const typed = untrack(() => draft);
			if (!from || !typed || typed.busy) return;
			const some = !!typed.text.trim() && typed.text !== typed.saved;
			if (some || typed.focused)
				keepDraft(edit, {
					kind: 'gap',
					...from,
					draft: { ...typed },
					typed: some
				});
			typed.busy = true;
			draft = undefined;
		};
	});
</script>

{#if draft}
	<ProseField
		source=""
		caret={0}
		{draft}
		focus={draft.focused}
		placeholder={t('value.markdownInsertPlaceholder')}
		{save}
		asTyped={from
			&& liveWrites(from.edit, (to: string) =>
				from!.edit.insertProse(from!.at, to)
			)}
		onclose={(keyboard) => {
			draft = undefined;
			// Its button shows once the field is gone.
			if (keyboard)
				inBackground(
					tick().then(
						() => button && takeFocus(button, { preventScroll: true })
					)
				);
		}}
	/>
{:else}
	<div class={['au-prose-insert', { shown }]}>
		<button
			bind:this={button}
			type="button"
			aria-label={shown ? undefined : t('value.markdownInsert')}
			title={t('value.markdownInsertHint')}
			onclick={() => open('')}
		>
			<IconPlus aria-hidden="true" />
			{#if shown}{t('value.markdownInsert')}{/if}
		</button>
		{#if shown}
			<!-- The blocks `/` lists, there to see where nothing else is: the field opens on a `/`. -->
			<button
				type="button"
				onclick={() => open('/')}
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
		/* Between a text's own elements it stands where the next one starts: its line in the middle of the gap above
		   that, not over the first line, where a list has a box to click. */
		:global(.au-markdown) > .au-prose-insert:not(.shown) button {
			top: -1.1rem;
		}
		/* A heading stands closer to what follows. */
		:global(.au-markdown > :is(h1, h2)) + .au-prose-insert:not(.shown) button {
			top: -0.725rem;
			height: 0.75rem;
			:global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		/* From the third level on, the gap is lower than the +, which would cover the heading's letters. */
		:global(.au-markdown > :is(h3, h4, h5, h6))
			+ .au-prose-insert:not(.shown)
			button {
			top: -0.55rem;
			height: 0.625rem;
			:global(svg) {
				width: 0.625rem;
				height: 0.625rem;
			}
		}
		/* After an image or a word that stands alone (HTML), which has no margin: on its lower edge. */
		:global(.au-markdown > :is(a, b, em, i, img, picture, span, strong))
			+ .au-prose-insert:not(.shown)
			button {
			top: -0.3125rem;
			height: 0.625rem;
			:global(svg) {
				width: 0.625rem;
				height: 0.625rem;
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
