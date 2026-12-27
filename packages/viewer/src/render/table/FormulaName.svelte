<script lang="ts">
	// Shows a computed column's name in the header's formula row: a field to rename it in place (the
	// `compute` option's key, not a label over it), with a list of every computed column to switch to
	// (its button, or Down in the field), and + before it to add one. Enter or leaving the field keeps the name,
	// Esc puts back what was there; a name another column has is said under it. Enter goes on to the
	// formula.
	import { tick, untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconPlus from '~icons/lucide/plus';
	import { inBackground } from '../in-background';
	import Listbox from '../Listbox.svelte';
	import { tooltip } from '../tooltip.svelte.ts';
	import type { FormulaEditing } from './formula-editing.svelte';
	import { composing } from '../typing';

	let {
		name,
		names,
		labelOf,
		formulas
	}: {
		/** Names the column, as the `compute` option keys it. */
		name: string;
		/** Lists every computed column the header shows, to switch to. */
		names: readonly string[];
		/** Gives a column's heading, as the list shows it. */
		labelOf: (c: string) => string;
		formulas: FormulaEditing;
	} = $props();

	const id = $props.id();
	let text = $state(untrack(() => name));
	let problem = $state<string>();
	let input = $state<HTMLInputElement>();
	let open = $state(false);
	let active = $state(0);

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

	function openList() {
		active = Math.max(0, names.indexOf(name));
		open = true;
	}

	/** Shows `c`'s formula instead, the keys in it. */
	async function pick(c: string) {
		open = false;
		if (c === name) return;
		if (text.trim() !== name && !keep()) return;
		await tick();
		formulas.focus(c);
	}

	function onkeydown(e: KeyboardEvent) {
		// The field's keys are its own, not the table's.
		e.stopPropagation();
		if (composing(e)) return;
		if (open) {
			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
				e.preventDefault();
				const n = names.length;
				active = (active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
				return;
			}
			if (e.key === 'Enter') {
				e.preventDefault();
				inBackground(pick(names[active]));
				return;
			}
			if (e.key === 'Escape') {
				e.preventDefault();
				open = false;
				return;
			}
		}
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			openList();
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (keep()) formulas.focusing = { name: text.trim() || name };
		} else if (e.key === 'Escape') {
			e.preventDefault();
			text = name;
			problem = undefined;
		}
	}
</script>

<button
	class="tool-button tool-icon-button new"
	aria-label={t('formula.newColumn')}
	{@attach tooltip(() => t('formula.newColumn'))}
	onclick={() => formulas.add()}
>
	<IconPlus aria-hidden="true" />
</button>
<span
	class="name"
	onfocusout={(e) => {
		const to = e.relatedTarget as Node | null;
		if (!to || !e.currentTarget.contains(to)) open = false;
	}}
>
	<!-- One box: the name, and the button that lists the others at its end. -->
	<span class={['picker form-control', { invalid: problem !== undefined }]}>
		<input
			bind:this={input}
			bind:value={text}
			class="field"
			spellcheck="false"
			role="combobox"
			aria-label={t('formula.nameLabel')}
			aria-expanded={open}
			aria-controls="{id}-list"
			aria-activedescendant={open ? `${id}-${active}` : undefined}
			aria-invalid={problem !== undefined}
			aria-describedby={problem ? `${id}-problem` : undefined}
			oninput={() => (problem = undefined)}
			{onkeydown}
			onblur={(e) => {
				const to = e.relatedTarget as Node | null;
				if (to && e.currentTarget.parentElement?.contains(to)) return;
				if (text.trim() === name || !keep()) return;
				// The new name draws the row again: the formula's field, where Tab or a click went, takes the keys anew.
				if (
					to instanceof HTMLTextAreaElement
					&& to.closest('.au-formula-row') === input?.closest('.au-formula-row')
				)
					formulas.focusing = { name: text.trim() || name };
			}}
		/>
		<button
			class="toggle"
			tabindex={-1}
			aria-label={t('formula.columns')}
			aria-expanded={open}
			aria-controls="{id}-list"
			{@attach tooltip(() => t('formula.columns'))}
			onclick={() => (open ? (open = false) : openList())}
		>
			<IconChevronDown aria-hidden="true" />
		</button>
	</span>
	{#if open}
		<Listbox
			{id}
			field={input}
			label={t('formula.columns')}
			options={names.map((c) => ({ text: labelOf(c), current: c === name }))}
			{active}
			onpick={(i) => inBackground(pick(names[i]))}
			onclose={() => (open = false)}
		/>
	{/if}
	{#if problem}
		<span
			id="{id}-problem"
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
		.picker {
			display: flex;
			align-items: center;
			padding: 0 0 0 0.5rem;
			font-weight: var(--weight-medium);
			&:has(.field:focus-visible) {
				outline: 2px solid var(--color-accent);
				outline-offset: -1px;
			}
			&.invalid {
				border-color: var(--color-bad);
			}
		}
		.field {
			field-sizing: content;
			min-width: 6rem;
			max-width: 20rem;
			padding: 0.25rem 0;
			border: 0;
			background: none;
			font: inherit;
			outline: none;
		}
		/* Inside the box, at its end: the chevron says it lists more. */
		.toggle {
			display: inline-flex;
			align-self: stretch;
			align-items: center;
			padding-inline: 0.375rem;
			color: var(--color-muted);
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
				}
			}
		}
		.new {
			flex: none;
		}
		.problem {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-bad-ink);
		}
	}
</style>
