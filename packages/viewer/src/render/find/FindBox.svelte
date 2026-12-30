<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconChevronUp from '~icons/lucide/chevron-up';
	import IconList from '~icons/lucide/list';
	import IconSearch from '~icons/lucide/search';
	import IconSpace from '~icons/lucide/space';
	import IconX from '~icons/lucide/x';
	import { tooltip } from '../tooltip.svelte.ts';
	import { composing } from '../typing';

	/**
	 * Offers the search box every view finds with: the query, the switches for each word anywhere and for a regular expression,
	 * what was found, previous and next, and the same keys everywhere (Enter, Shift+Enter, Esc).
	 * Where it sits and what a match is stays the view's.
	 */
	let {
		query = $bindable(''),
		regex = $bindable(false),
		words = $bindable(false),
		label,
		status,
		busy = false,
		problem,
		note,
		canStep,
		disabled = false,
		onstep,
		onescape,
		ondown,
		onclose,
		onstop,
		controls,
		input = $bindable(),
		below,
		list
	}: {
		query?: string;
		regex?: boolean;
		/** Finds rows holding each word in any of their values (ValueList.unitOf), rather than the text as typed in one value. */
		words?: boolean;
		/** Names what the box finds, as its placeholder and name. */
		label: string;
		/** Tells what was found so far, shown once something is typed: "3 of 12", "No matches". */
		status: string;
		/** More matches may come. */
		busy?: boolean;
		/** Says why nothing can be found: a pattern that isn't one, one that ran too long. */
		problem?: string;
		/** Says what isn't searched, under the box. */
		note?: string;
		canStep: boolean;
		/** Disables typing in the box when nothing is shown that it could find in. */
		disabled?: boolean;
		/** Steps to the next match with Enter, ▼ (+1), and to the previous with Shift+Enter, ▲ (-1). */
		onstep: (by: 1 | -1) => void;
		/** Runs on Esc: the view's own; empties the box when not given. */
		onescape?: () => void;
		/** Moves ↓ from the box, into what the view shows. */
		ondown?: () => void;
		/** Shows a close button, for a box the reader opened. */
		onclose?: () => void;
		/** Shows a Stop button while `busy`, for a search that can stop and keep what it found. */
		onstop?: () => void;
		/** Holds the id of a list of results the box drives. */
		controls?: string;
		input?: HTMLInputElement;
		/** Shows a list of what was found, under the box. */
		below?: Snippet;
		/** Shows a button that shows or hides `below`, pressed while it shows; without it, `below` always shows. */
		list?: { shown: boolean; toggle: () => void };
	} = $props();

	function onkeydown(e: KeyboardEvent) {
		// An input method's keys (Enter to commit a Chinese candidate) are not the view's.
		if (composing(e)) return;
		if (e.key === 'Enter') onstep(e.shiftKey ? -1 : 1);
		else if (e.key === 'Escape') {
			if (onescape) onescape();
			else if (query) query = '';
			else return;
		} else if (e.key === 'ArrowDown' && ondown) ondown();
		else return;
		e.preventDefault();
	}

	const typed = $derived(!!query.trim());
</script>

<div class="au-find-box box">
	<div class="row">
		<div class={['search-field', { disabled }]}>
			<IconSearch aria-hidden="true" />
			<input
				type="search"
				bind:this={input}
				bind:value={query}
				{onkeydown}
				{disabled}
				placeholder={label}
				aria-label={label}
				aria-controls={controls}
			/>
			<button
				class="flag reach"
				aria-pressed={words}
				{disabled}
				aria-label={t('find.words')}
				{@attach tooltip(() => t('find.wordsTitle'))}
				onclick={() => {
					words = !words;
					input?.focus();
				}}
			>
				<IconSpace aria-hidden="true" />
			</button>
			<button
				class="flag regex reach"
				aria-pressed={regex}
				{disabled}
				aria-label={t('find.regex')}
				{@attach tooltip(() => t('find.regex'))}
				onclick={() => {
					regex = !regex;
					input?.focus();
				}}
			>
				.*
			</button>
		</div>
		{#if typed}
			<span
				class="au-find-status status readout"
				aria-live="polite"
				aria-busy={busy}
			>
				{status}
			</span>
			{#if busy && onstop}
				<button
					class="au-find-stop secondary-button stop"
					onclick={onstop}
					{@attach tooltip(() => t('find.stopTitle'))}
				>
					{t('find.stop')}
				</button>
			{/if}
			<button
				class="au-find-step icon-button"
				disabled={!canStep}
				aria-label={t('find.previousMatch')}
				{@attach tooltip(() => t('find.previousMatchTitle'))}
				onclick={() => onstep(-1)}
			>
				<IconChevronUp
					class="icon"
					aria-hidden="true"
				/>
			</button>
			<button
				class="au-find-step icon-button"
				disabled={!canStep}
				aria-label={t('find.nextMatch')}
				{@attach tooltip(() => t('find.nextMatchTitle'))}
				onclick={() => onstep(1)}
			>
				<IconChevronDown
					class="icon"
					aria-hidden="true"
				/>
			</button>
		{/if}
		{#if list}
			<button
				class="icon-button"
				aria-pressed={list.shown}
				aria-label={t('find.list')}
				{@attach tooltip(() => t('find.listTitle'))}
				onclick={() => {
					list.toggle();
					input?.focus();
				}}
			>
				<IconList
					class="icon"
					aria-hidden="true"
				/>
			</button>
		{/if}
		{#if onclose}
			<button
				class="icon-button"
				onclick={onclose}
				aria-label={t('find.close')}
				{@attach tooltip(() => t('find.close'))}
			>
				<IconX
					class="icon"
					aria-hidden="true"
				/>
			</button>
		{/if}
	</div>
	<!-- A box of its own, for a host to lay it over what lies under a box one line tall. -->
	<div class="under">
		{#if typed && problem}
			<p
				class="problem error-note"
				role="alert"
			>
				{problem}
			</p>
		{/if}
		{#if typed && note}
			<p class="au-find-note note-line readout">{note}</p>
		{/if}
		{#if !list || list.shown}{@render below?.()}{/if}
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.box {
			display: flex;
			min-height: 0;
			min-width: 0;
			flex-direction: column;
		}
		.under {
			display: flex;
			min-height: 0;
			flex-direction: column;
		}
		.row {
			display: flex;
			min-width: 0;
			align-items: center;
			gap: 0.25rem;
		}
		.search-field.disabled {
			opacity: 0.5;
		}
		.flag {
			display: inline-flex;
			align-items: center;
			margin-right: 0.125rem;
			padding: 0.125rem 0.375rem;
			border-radius: var(--radius-sm);
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			&[aria-pressed='true'] {
				background-color: var(--color-accent-soft);
				color: var(--color-ink);
				box-shadow: 0 0 0 1px var(--color-accent-solid);
			}
			@media (hover: hover) {
				&:not([aria-pressed='true']):hover {
					background-color: var(--color-tint);
				}
			}
		}
		/* Under a finger: further apart, 44px high to the touch and as wide as the room allows. */
		@media (pointer: coarse) {
			.row {
				gap: 0.75rem;
			}
			.flag,
			.row :global(.icon-button) {
				--au-reach-x: -6px;
			}
		}
		.status {
			flex-shrink: 0;
		}
		/* Sits in the box's line beside the count, so smaller than a dialog's button. */
		.stop {
			flex-shrink: 0;
			padding: 0.125rem 0.5rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.row :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		.problem,
		.note-line {
			padding-top: 0.25rem;
		}
	}
</style>
