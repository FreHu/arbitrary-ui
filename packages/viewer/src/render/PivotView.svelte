<script lang="ts">
	import type { Hint, Path } from '@arbitrary-ui/core/infer/hints';
	import {
		pivotShape,
		withNotes,
		type Shape
	} from '@arbitrary-ui/core/infer/shape';
	import { ComparisonRules } from './comparison-rules.svelte';
	import CompareMenu from './CompareMenu.svelte';
	import { hintAt, settings } from './context';
	import TableView from './TableView.svelte';

	/**
	 * Objects compared key by key (files opened together, environments, `view: "pivot"`), under
	 * the comparison's rules: the `compare` hints, and what the reader turns on in its menu.
	 */
	let {
		value,
		shape: detected,
		path = [],
		hint,
		depth = 0
	}: {
		value: Record<string, unknown>;
		/** As detected, without the rules. */
		shape: Extract<Shape, { kind: 'table' }>;
		path?: Path;
		hint?: Hint;
		depth?: number;
	} = $props();

	const s = settings();
	const rules = new ComparisonRules({
		settings: s,
		path: () => path,
		hint: () => hint,
		sides: 1
	});
	/** Lists line up by the rules (`unordered`, `by`) only when one says how. */
	const reordered = $derived(
		!!rules.current.unordered
			|| !!rules.current.by
			|| Object.values(s.hints).some(
				(h) => h.compare && (h.compare.unordered || h.compare.by)
			)
	);
	const shape = $derived.by(() => {
		if (!rules.rules || !reordered) return detected;
		const again = pivotShape(value, detected.pivot || 'differs', rules.rules);
		return again.kind === 'table'
			? withNotes(
					again,
					(c, segments) => hintAt(s, [...path, c, ...segments])?.description
				)
			: detected;
	});
</script>

<TableView
	columns={shape.columns}
	rows={shape.rows}
	pivot={shape.pivot}
	segments={shape.segments}
	labels={shape.labels}
	compareRules={rules.rules}
	{path}
	{hint}
	{depth}
>
	{#snippet comparisonMenu()}<CompareMenu {rules} />{/snippet}
</TableView>
