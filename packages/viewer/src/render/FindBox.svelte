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
	const step =
		'au-find-step rounded p-1 text-muted hover:bg-tint hover:text-ink-soft disabled:opacity-40';
</script>

<div class="au-find-box flex min-h-0 min-w-0 flex-col">
	<div class="flex min-w-0 items-center gap-1">
		<div
			class="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-line bg-surface pl-2 focus-within:border-accent-solid {disabled
				? 'opacity-50'
				: ''}"
		>
			<IconSearch
				class="size-3.5 shrink-0 text-muted"
				aria-hidden="true"
			/>
			<input
				type="search"
				bind:this={input}
				bind:value={query}
				{onkeydown}
				{disabled}
				placeholder={label}
				aria-label={label}
				aria-controls={controls}
				class="min-w-0 flex-1 bg-transparent py-1 text-xs outline-none [&::-webkit-search-cancel-button]:hidden"
			/>
			<button
				class="mr-0.5 rounded px-1.5 py-0.5 font-mono text-xs {regex
					? 'bg-accent-soft text-ink ring-1 ring-accent-solid'
					: 'text-muted hover:bg-tint'}"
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
				class="au-find-status shrink-0 text-xs text-muted tabular-nums"
				aria-live="polite"
				aria-busy={busy}
			>
				{status}
			</span>
			<button
				class={step}
				disabled={!canStep}
				aria-label={t('find.previousMatch')}
				use:tooltip={t('find.previousMatchTitle')}
				onclick={() => onstep(-1)}
			>
				<IconChevronUp
					class="size-3.5"
					aria-hidden="true"
				/>
			</button>
			<button
				class={step}
				disabled={!canStep}
				aria-label={t('find.nextMatch')}
				use:tooltip={t('find.nextMatchTitle')}
				onclick={() => onstep(1)}
			>
				<IconChevronDown
					class="size-3.5"
					aria-hidden="true"
				/>
			</button>
		{/if}
		{#if onclose}
			<button
				class="rounded p-1 text-muted hover:bg-tint hover:text-ink-soft"
				onclick={onclose}
				aria-label={t('find.close')}
				use:tooltip={t('find.close')}
			>
				<IconX
					class="size-3.5"
					aria-hidden="true"
				/>
			</button>
		{/if}
	</div>
	{#if typed && problem}
		<p
			class="pt-1 text-xs text-bad"
			role="alert"
		>
			{problem}
		</p>
	{/if}
	{@render below?.()}
</div>
