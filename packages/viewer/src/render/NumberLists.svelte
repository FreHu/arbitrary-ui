<script
	lang="ts"
	module
>
	/** Holds one list of numbers and where it is in the data. */
	export interface ShownNumbers {
		path: Path;
		value: unknown[];
		/** Names it to a screen reader. */
		label: string;
	}
</script>

<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { Snippet } from 'svelte';
	import { changeable } from './Changeable.svelte';
	import { settings } from './context';
	import { FieldEdits } from './field-edits.svelte';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Has lists of numbers changed in place, each whole in a field of its own, where no object, list or table around
	 * them does it: one alone in its document or its block, and the lists of a list.
	 */
	let {
		lists,
		shown
	}: {
		lists: ShownNumbers[];
		/** Draws one as it reads. */
		shown: Snippet<[unknown[]]>;
	} = $props();

	const s = settings();
	const edits = new FieldEdits(s, () =>
		lists.map((l, i) => ({ ...l, id: String(i) }))
	);
</script>

<div
	class={['number-lists', { 'au-editing': edits.able }]}
	{@attach edits.listen}
>
	{#each lists as { path, value, label }, i (i)}
		{const readonly = $derived(edits.readonly(path, value))}
		<span
			class={[
				'item',
				{ 'au-changeable': edits.able, 'au-readonly': !!readonly }
			]}
			{@attach tooltip(() => readonly)}
			data-change={edits.able ? String(i) : undefined}
		>
			{#snippet drawn()}
				{@render shown(value)}
			{/snippet}
			{@render changeable(edits, String(i), label, value, readonly, drawn)}
		</span>
	{/each}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.number-lists {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem 0.75rem;
		}
		.item {
			min-width: 0;
		}
	}
</style>
