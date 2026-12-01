<!-- Shows a row's name as a field to change it in place, as a file manager renames: Enter saves, Escape cancels, a problem shows under it. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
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
		if (value.trim() === ed.value) return close();
		saving = true;
		problem = await ed.save(value.trim());
		saving = false;
		if (problem === undefined) close();
		else input?.focus();
	}
</script>

<span class="rename">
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
			}
		}}
		onblur={() => inBackground(save())}
		onclick={(e) => e.stopPropagation()}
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
		.problem {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-bad-ink);
			text-align: start;
		}
	}
</style>
