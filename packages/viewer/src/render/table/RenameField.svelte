<!-- Inline rename input. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from '../in-background';
	import type { RowEdit } from './row-commands';

	let {
		edit,
		ondone
	}: {
		edit: RowEdit;
		/** Closes the field: saved, unchanged, or cancelled. */
		ondone: () => void;
	} = $props();

	// The edit as the field opened with it: the row it belongs to may be gone by the time it closes.
	const ed = untrack(() => edit);
	// What it starts as; typing changes it from there.
	let value = $state(ed.value);
	/** The field holds the value as written in the file (F2), not in the reader's spelling. */
	let plain = $state(false);
	/** Holds what the field started as, in the spelling it now holds: unchanged, nothing is saved. */
	const started = $derived(
		plain && ed.asWritten ? ed.asWritten.value : ed.value
	);

	/**
	 * Swaps the field between the value the way the reader writes it and as written in the file, the
	 * value it opened with in that spelling, selected whole.
	 */
	function swapSpelling() {
		if (!ed.asWritten) return;
		plain = !plain;
		value = plain ? ed.asWritten.value : ed.value;
		problem = undefined;
		queueMicrotask(() => input?.select());
	}
	const problemId = $props.id();
	let problem = $state<string>();
	let saving = false;
	/** Marks the field closed: the blur its removal sends saves nothing. */
	let closed = false;
	let input = $state<HTMLInputElement>();

	onMount(() => {
		input?.focus();
		const [start, end] = ed.select ?? [0, ed.value.length];
		input?.setSelectionRange(start, end);
	});

	function close() {
		if (closed) return;
		closed = true;
		ondone();
	}

	/** Saves what was typed, unless it's what was there; a problem keeps the field open, said under it. */
	async function save() {
		if (saving || closed) return;
		if (value.trim() === started) return close();
		saving = true;
		problem = await (plain && ed.asWritten ? ed.asWritten : ed).save(
			value.trim()
		);
		saving = false;
		if (problem === undefined) close();
		else input?.focus();
	}
</script>

<span
	class="rename"
	class:over={!!ed.over}
	class:end={ed.over?.end}
	style:width={ed.over ? `${ed.over.width}px` : undefined}
>
	<input
		bind:this={input}
		bind:value
		class="form-control field"
		aria-label={ed.label}
		aria-invalid={problem !== undefined}
		aria-describedby={problem ? problemId : undefined}
		oninput={() => (problem = undefined)}
		onkeydown={(e) => {
			// The field's keys are its own: not the row's, not the table's.
			e.stopPropagation();
			if (e.key === 'Enter') {
				e.preventDefault();
				inBackground(save());
			} else if (e.key === 'Escape') {
				e.preventDefault();
				close();
			} else if (e.key === 'F2' && ed.asWritten) {
				e.preventDefault();
				swapSpelling();
			}
		}}
		onblur={() => inBackground(save())}
		onclick={(e) => e.stopPropagation()}
	/>
	{#if ed.asWritten && !problem}
		<span class="hint">
			{plain ? t('table.editYourWay') : t('table.editAsWritten')}
		</span>
	{/if}
	{#if problem}
		<span
			id={problemId}
			class="problem"
			role="alert"
		>
			{problem}
		</span>
	{/if}
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.rename {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			min-width: 0;
		}
		.field {
			width: 100%;
			min-width: 6rem;
			padding: 0.125rem 0.375rem;
			font: inherit;
			text-align: inherit;
		}
		/* Laid over the cell: the cell keeps the width its value took, and the field, as wide as what
		   it holds, starts where the value did and reaches over the cells beside it. */
		.rename.over {
			position: relative;
			display: block;
			height: 1lh;
			--edge: calc(0.375rem + 1px);
		}
		.over .field {
			position: absolute;
			z-index: 1;
			inset-block-start: 50%;
			inset-inline-start: calc(-1 * var(--edge));
			translate: 0 -50%;
			width: auto;
			min-width: calc(100% + 2 * var(--edge));
			max-width: min(40rem, 80vw);
			field-sizing: content;
		}
		.over.end .field {
			inset-inline: auto calc(-1 * var(--edge));
		}
		.hint {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			text-align: start;
		}
		.over .hint,
		.over .problem {
			position: absolute;
			z-index: 1;
			inset-block-start: calc(100% + 0.375rem);
			inset-inline-start: calc(-1 * var(--edge));
			width: max-content;
			max-width: 24rem;
			padding: 0.125rem 0.375rem;
			border-radius: var(--radius-sm, 0.25rem);
			background-color: var(--color-canvas);
			white-space: normal;
		}
		.problem {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-bad-ink);
			text-align: start;
		}
	}
</style>
