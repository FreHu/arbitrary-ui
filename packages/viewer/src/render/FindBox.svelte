<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconChevronUp from '~icons/lucide/chevron-up';
	import IconSearch from '~icons/lucide/search';
	import IconX from '~icons/lucide/x';
	import { tooltip } from './tooltip';

	/**
	 * The search box every view finds with: the query, the `.*` switch for a regular expression,
	 * what was found, previous and next, and the same keys everywhere (Enter, Shift+Enter, Esc).
	 * Where it sits and what a match is stays the view's.
	 */
	let {
		query = $bindable(''),
		regex = $bindable(false),
		label,
		status,
		busy = false,
		problem,
		canStep,
		disabled = false,
		onstep,
		onescape,
		ondown,
		onclose,
		controls,
		input = $bindable(),
		below
	}: {
		query?: string;
		regex?: boolean;
		/** What the box finds, as its placeholder and name. */
		label: string;
		/** What was found so far, shown once something is typed: "3 of 12", "No matches". */
		status: string;
		/** More matches may come. */
		busy?: boolean;
		/** Why nothing can be found: a pattern that isn't one, one that ran too long. */
		problem?: string;
		canStep: boolean;
		/** Nothing shown it could find in: the box can't be typed in. */
		disabled?: boolean;
		/** Enter, ▼: +1; Shift+Enter, ▲: -1. */
		onstep: (by: 1 | -1) => void;
		/** Esc: the view's own; empties the box when not given. */
		onescape?: () => void;
		/** ↓ from the box, into what the view shows. */
		ondown?: () => void;
		/** A close button, for a box the reader opened. */
		onclose?: () => void;
		/** The id of a list of results the box drives. */
		controls?: string;
		input?: HTMLInputElement;
		/** A list of what was found, under the box. */
		below?: Snippet;
	} = $props();

	function onkeydown(e: KeyboardEvent) {
		// An input method's keys (Enter to commit a Chinese candidate) are not the view's.
		if (e.isComposing || e.keyCode === 229) return;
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
		<div
			class="search-field"
			class:disabled
		>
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
				class="regex"
				aria-pressed={regex}
				{disabled}
				aria-label={t('find.regex')}
				use:tooltip={t('find.regexTitle')}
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
			<button
				class="au-find-step icon-button"
				disabled={!canStep}
				aria-label={t('find.previousMatch')}
				use:tooltip={t('find.previousMatchTitle')}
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
				use:tooltip={t('find.nextMatchTitle')}
				onclick={() => onstep(1)}
			>
				<IconChevronDown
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
				use:tooltip={t('find.close')}
			>
				<IconX
					class="icon"
					aria-hidden="true"
				/>
			</button>
		{/if}
	</div>
	{#if typed && problem}
		<p
			class="problem error-note"
			role="alert"
		>
			{problem}
		</p>
	{/if}
	{@render below?.()}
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
		.row {
			display: flex;
			min-width: 0;
			align-items: center;
			gap: 0.25rem;
		}
		.search-field.disabled {
			opacity: 0.5;
		}
		.regex {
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
		.status {
			flex-shrink: 0;
		}
		.row :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		.problem {
			padding-top: 0.25rem;
		}
	}
</style>
