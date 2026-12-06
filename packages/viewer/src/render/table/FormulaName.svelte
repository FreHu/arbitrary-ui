<script lang="ts">
	// Shows a computed column's name in the header's formula row, in a field to rename it in place: the
	// `compute` option's key, not a label over it. Enter or leaving the field keeps it, Esc puts back
	// what was there; a name another column has is said under it. Enter goes on to the formula.
	import { untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { FormulaEditing } from './formula-editing.svelte';

	let {
		name,
		formulas
	}: {
		/** Names the column, as the `compute` option keys it. */
		name: string;
		formulas: FormulaEditing;
	} = $props();

	const problemId = $props.id();
	let text = $state(untrack(() => name));
	let problem = $state<string>();
	let input = $state<HTMLInputElement>();

	// Takes the keys when a new column asks for its name, the name selected for typing over.
	$effect(() => {
		if (formulas.naming !== name || !input) return;
		untrack(() => (formulas.naming = undefined));
		input.focus();
		input.select();
	});

	/** Keeps the name typed; says what's wrong instead, and keeps the field, where it can't be. */
	function keep(): boolean {
		problem = formulas.rename(name, text);
		if (problem) return false;
		if (!text.trim()) text = name;
		return true;
	}
</script>

<span class="name">
	<input
		bind:this={input}
		bind:value={text}
		class="form-control field"
		spellcheck="false"
		aria-label={t('formula.nameLabel')}
		aria-invalid={problem !== undefined}
		aria-describedby={problem ? problemId : undefined}
		oninput={() => (problem = undefined)}
		onkeydown={(e) => {
			// The field's keys are its own, not the table's.
			e.stopPropagation();
			if (e.key === 'Enter') {
				e.preventDefault();
				if (keep()) formulas.focusing = { name: text.trim() || name };
			} else if (e.key === 'Escape') {
				e.preventDefault();
				text = name;
				problem = undefined;
			}
		}}
		onblur={() => {
			if (text.trim() !== name) keep();
		}}
	/>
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
		.name {
			display: flex;
			flex: none;
			flex-direction: column;
			gap: 0.25rem;
		}
		.field {
			field-sizing: content;
			min-width: 6rem;
			max-width: 20rem;
			padding: 0.125rem 0.375rem;
			font: inherit;
			font-weight: 500;
		}
		.problem {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-bad-ink);
		}
	}
</style>
