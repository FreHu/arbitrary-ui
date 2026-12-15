<script lang="ts">
	import NoteEditor from './NoteEditor.svelte';
	import type { ComparisonRules } from './comparison-rules.svelte';
	import type { ExpectTarget } from './expected-items';

	/**
	 * Writes why a change is expected, where its menu was, while there is a change to write it for:
	 * Done keeps the change as expected with the reason, Remove takes the expected change away.
	 * Closing clears the target.
	 */
	let {
		rules,
		target = $bindable(),
		at
	}: {
		rules: ComparisonRules;
		target: ExpectTarget | undefined;
		at: { x: number; y: number };
	} = $props();

	const onclose = () => (target = undefined);
	const entry = $derived(
		target && rules.expected?.[target.key]?.[target.field]
	);
</script>

{#if target}
	{const { key, field, from, to } = $derived(target)}
	<NoteEditor
		x={at.x}
		y={at.y}
		title={target.title}
		text={entry?.note ?? ''}
		onsave={(note) => {
			rules.expect(key, field, {
				from,
				to,
				...(note.trim() && { note: note.trim() })
			});
			onclose();
		}}
		onremove={entry
			? () => {
					rules.expect(key, field, undefined);
					onclose();
				}
			: undefined}
		{onclose}
	/>
{/if}
