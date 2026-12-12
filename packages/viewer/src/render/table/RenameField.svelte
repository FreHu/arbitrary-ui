<!-- Inline rename input. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from '../in-background';
	import type { FieldClose, RowEdit } from './row-commands';

	let {
		edit,
		ondone
	}: {
		edit: RowEdit;
		/** Closes the field: saved, unchanged, or cancelled; `how` says how, and where to go next. */
		ondone: (how: FieldClose) => void;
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
	let box = $state<HTMLElement>();
	/** Marks a field over a cell whose text is aligned to its end: it grows toward the start. */
	let end = $state(false);

	onMount(() => {
		const cell = ed.over ? box?.closest('td, th') : undefined;
		if (cell) {
			const align = getComputedStyle(cell).textAlign;
			end = align === 'right' || align === 'end';
		}
		input?.focus();
		const [start, stop] = ed.select ?? [0, ed.value.length];
		input?.setSelectionRange(start, stop);
	});

	function close(how: FieldClose) {
		if (closed) return;
		closed = true;
		ondone(how);
	}

	/**
	 * Saves what was typed, unless it's what was there, then closes `how`; a problem keeps the field
	 * open, said under it.
	 */
	async function save(how: FieldClose) {
		if (saving || closed) return;
		if (value.trim() === started) return close(how);
		saving = true;
		problem = await (plain && ed.asWritten ? ed.asWritten : ed).save(
			value.trim()
		);
		saving = false;
		if (problem === undefined) close(how);
		else input?.focus();
	}

	/** Says where Enter or Tab goes once the value is saved; undefined for a key that doesn't close the field. */
	function goes(e: KeyboardEvent): FieldClose | undefined {
		if (e.key === 'Enter' && !ed.over) return 'stay';
		if (e.key === 'Enter') return e.shiftKey ? 'up' : 'down';
		if (e.key === 'Tab' && ed.over) return e.shiftKey ? 'previous' : 'next';
		return undefined;
	}
</script>

<span
	bind:this={box}
	class="rename"
	class:over={ed.over}
	class:end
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
			const how = goes(e);
			if (how) {
				e.preventDefault();
				inBackground(save(how));
			} else if (e.key === 'Escape') {
				e.preventDefault();
				close('stay');
			} else if (e.key === 'F2' && ed.asWritten) {
				e.preventDefault();
				swapSpelling();
			}
		}}
		onblur={() => inBackground(save('away'))}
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
		/* Laid over the cell, whose content stays under it, so the column keeps its width. The box
		   takes the cell's padding: the field starts where the value does, as wide as what it holds,
		   and reaches over the cells beside it. It covers the cell, a wrapped value's other lines too.
		   The table puts the cell in position (.au-editing-cell). */
		.rename.over {
			position: absolute;
			inset: 0;
			z-index: 1;
			display: flex;
			flex-direction: row;
			align-items: flex-start;
			padding: inherit;
			background-color: var(--color-canvas);
			--edge: calc(0.375rem + 1px);
		}
		/* Grown toward the start: the overflow of flex-end goes past the start edge. */
		.rename.over.end {
			justify-content: flex-end;
		}
		.over .field {
			flex: none;
			margin-block-start: calc(-0.125rem - 1px);
			margin-inline: calc(-1 * var(--edge));
			width: auto;
			min-width: calc(100% + 2 * var(--edge));
			max-width: min(40rem, 80vw);
			field-sizing: content;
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
			inset-inline-start: 0;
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
