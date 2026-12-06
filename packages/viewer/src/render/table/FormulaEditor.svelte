<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { RecordShape } from '@arbitrary-ui/core/infer/formula/shapes';
	import type { CheckOptions } from '@arbitrary-ui/core/infer/formula/check';
	import { floating } from '../floating';
	import FormulaInput from '../formula/FormulaInput.svelte';
	import type { FormulaBox, FormulaPreview } from './formula-editing.svelte';

	/**
	 * Writes a column's formula in a small popup where the menu was: a new column's, or a computed
	 * column's. The formula box suggests the table's fields and functions and says what's wrong;
	 * under it, what the formula gives for the first items. Enter keeps it, Esc leaves things as
	 * they were.
	 */
	let {
		box,
		formula,
		columns,
		row,
		valuesOf,
		locale,
		labelOf,
		preview,
		onsave,
		onremove,
		onclose
	}: {
		box: FormulaBox;
		/** Holds the formula as it is, empty for a new one. */
		formula: string;
		/** Lists the columns the formula can read, by key, which a new column's name can't take. */
		columns: readonly string[];
		/** Describes the table's items, for the suggestions and checks. */
		row: RecordShape;
		valuesOf: CheckOptions['valuesOf'];
		locale?: string;
		labelOf: (c: string) => string;
		preview: (name: string, text: string) => FormulaPreview;
		onsave: (name: string, text: string) => void;
		/** Takes the column away; unset for a new one. */
		onremove?: () => void;
		onclose: () => void;
	} = $props();

	/** Tells whether a new column opens with a name of ours, selected for typing over. */
	const placeholder = untrack(() => !box.name && !box.start?.name);
	/** Picks the first "New column 1", "New column 2"… that no column has. */
	function freeName(): string {
		for (let n = 1; ; n++) {
			const candidate = t('formula.defaultName', { n: String(n) });
			if (!untrack(() => columns).includes(candidate)) return candidate;
		}
	}
	let name = $state(
		untrack(
			() => box.name ?? (box.start?.name || (placeholder ? freeName() : ''))
		)
	);
	let text = $state(untrack(() => formula));
	let editor: HTMLElement | undefined = $state();

	// A formula to start from puts the cursor where it is to be finished: in `contains('…')`, at the end.
	$effect(() => {
		const start = untrack(() => box.start);
		const field = editor?.querySelector('textarea');
		if (!start || !field) return;
		const caret = start.caret ?? start.text.length;
		requestAnimationFrame(() => field.setSelectionRange(caret, caret));
	});

	const title = $derived(
		box.name
			? t('formula.editTitle', { name: labelOf(box.name) })
			: t('formula.columnTitle')
	);
	const shown = $derived(preview(name, text));
	const savable = $derived(!!text.trim() && !shown.error);

	function save() {
		if (savable) onsave(name, text);
	}
</script>

<div
	bind:this={editor}
	use:floating={{
		x: box.x,
		y: box.y,
		onclose,
		// A new column without a suggested name asks for one first.
		focus: box.name || box.start?.name ? 'textarea' : 'input'
	}}
	class="au-formula-editor popup menu"
	role="dialog"
	aria-label={title}
>
	<div class="title">{title}</div>
	<label class="row">
		<span class="label">{t('formula.name')}</span>
		<input
			class="form-control"
			bind:value={name}
			{@attach (el) => {
				// After the popup puts the keys here: typing replaces our name.
				if (placeholder) requestAnimationFrame(() => el.select());
			}}
			onkeydown={(e) => {
				if (e.key !== 'Enter') return;
				e.preventDefault();
				editor?.querySelector('textarea')?.focus();
			}}
		/>
	</label>
	<div class="row">
		<span class="label">{t('formula.formula')}</span>
		<FormulaInput
			bind:value={text}
			{row}
			{valuesOf}
			{locale}
			onsubmit={save}
		/>
	</div>
	<div
		class="preview"
		class:error={!!shown.error}
		role="status"
	>
		{shown.error ?? shown.text ?? ''}
	</div>
	<div class="buttons">
		{#if onremove}
			<button
				class="action"
				onclick={onremove}
			>
				{t('formula.remove')}
			</button>
		{/if}
		<button
			class="action done"
			disabled={!savable}
			onclick={save}
		>
			{t('formula.done')}
		</button>
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.au-formula-editor {
			display: flex;
			width: 28rem;
			max-width: calc(100vw - 2rem);
			flex-direction: column;
			gap: 0.5rem;
			padding: 0.75rem;
			font-size: var(--text-xs);
		}
		.title {
			font-weight: 600;
		}
		.row {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
		}
		.label {
			color: var(--color-muted);
		}
		.preview {
			min-height: 1.25rem;
			color: var(--color-muted);
			overflow-wrap: anywhere;
		}
		.preview.error {
			color: var(--color-warn-ink);
		}
		.buttons {
			display: flex;
			justify-content: flex-end;
			gap: 0.75rem;
		}
		.done {
			font-weight: 600;
		}
	}
</style>
