<script lang="ts">
	import NoteEditor from './NoteEditor.svelte';
	import type { ComparisonRules } from './comparison-rules.svelte';
	import type { ExpectTarget } from './expected-items';

	/**
	 * Writes why a change is expected, where its menu was: Done keeps the change as expected with the
	 * reason, Remove takes the expected change away.
	 */
	let {
		rules,
		target,
		x,
		y,
		onclose
	}: {
		rules: ComparisonRules;
		target: ExpectTarget;
		x: number;
		y: number;
		onclose: () => void;
	} = $props();

	const entry = $derived(rules.expected?.[target.key]?.[target.field]);
</script>

<NoteEditor
	{x}
	{y}
	title={target.title}
	text={entry?.note ?? ''}
	onsave={(note) => {
		rules.expect(target.key, target.field, {
			from: target.from,
			to: target.to,
			...(note.trim() && { note: note.trim() })
		});
		onclose();
	}}
	onremove={entry
		? () => {
				rules.expect(target.key, target.field, undefined);
				onclose();
			}
		: undefined}
	{onclose}
/>
