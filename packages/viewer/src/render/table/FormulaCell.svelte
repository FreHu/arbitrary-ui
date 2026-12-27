<script lang="ts">
	// Shows a computed column's formula in the header's formula row, in a field to change it in place,
	// with the suggestions and checks of every formula box. The column under it follows as you type;
	// Enter or leaving the field keeps it, Esc puts back what was there. Enter leaves the keys in it.
	import { untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import FormulaInput from '../formula/FormulaInput.svelte';
	import type { FormulaEditing } from './formula-editing.svelte';
	import { composing } from '../typing';

	let {
		name,
		label,
		formula,
		formulas,
		locale
	}: {
		/** Names the column, as the `compute` option keys it. */
		name: string;
		/** Gives the column's heading, for the field's name. */
		label: string;
		/** Holds the formula as it is worked out now: the draft's while one is. */
		formula: string;
		formulas: FormulaEditing;
		/** Formats the counts in the notes. */
		locale?: string;
	} = $props();

	/** Holds how long typing pauses before the column follows. */
	const PAUSE_MS = 150;

	let text = $state(untrack(() => formula));
	let editing = $state(false);
	let slot = $state<HTMLElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;

	// What the field shows follows the formula while it isn't being written in.
	$effect(() => {
		const f = formula;
		if (!untrack(() => editing)) text = f;
	});

	// Takes the keys when a menu, a chip or a new column asks for this field.
	$effect(() => {
		const want = formulas.focusing;
		const field = slot?.querySelector('textarea');
		if (want?.name !== name || !field) return;
		untrack(() => (formulas.focusing = undefined));
		field.focus();
		const caret = want.caret ?? field.value.length;
		field.setSelectionRange(caret, caret);
		field.scrollIntoView({ block: 'nearest' });
	});

	$effect(() => () => clearTimeout(timer));

	function typed(next: string) {
		text = next;
		editing = true;
		clearTimeout(timer);
		timer = setTimeout(() => formulas.type(name, next), PAUSE_MS);
	}

	function keep() {
		clearTimeout(timer);
		editing = false;
		formulas.keep(name, text);
	}

	function revert() {
		clearTimeout(timer);
		// Nothing to put back: Esc closes the row.
		if (text === formula && !formulas.drafting(name)) {
			formulas.close(slot, name);
			return;
		}
		editing = false;
		formulas.revert();
		text = formula;
	}
</script>

<!-- The field's keys are its own, not the table's. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={slot}
	class={['au-formula-slot slot', { editing }]}
	onfocusin={() => (editing = true)}
	onfocusout={(e) => {
		const to = e.relatedTarget as Node | null;
		if (to && slot?.contains(to)) return;
		if (editing) keep();
	}}
	onkeydown={(e) => {
		e.stopPropagation();
		if (composing(e) || e.key !== 'Escape') return;
		e.preventDefault();
		revert();
	}}
	onmousedown={(e) => e.stopPropagation()}
>
	<FormulaInput
		bind:value={() => text, typed}
		row={formulas.row(name)}
		valuesOf={formulas.valuesOf}
		{locale}
		label={t('formula.editTitle', { name: label })}
		onsubmit={keep}
	/>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.slot {
			min-width: 0;
			font-weight: 400;
			white-space: normal;
		}
	}
</style>
