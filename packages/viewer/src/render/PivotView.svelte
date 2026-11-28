<script lang="ts">
	import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
	import {
		isComparedColumn,
		pivotShape,
		withNotes,
		type ColumnKey,
		type Row,
		type Shape
	} from '@arbitrary-ui/core/infer/shape';
	import { ComparisonRules } from './comparison-rules.svelte';
	import CompareMenu from './CompareMenu.svelte';
	import CopyDifferences from './CopyDifferences.svelte';
	import {
		splitExpected,
		valueChanges,
		type Compared
	} from '@arbitrary-ui/core/infer/patch';
	import { keyNoteAt, settings } from './context';
	import TableView from './TableView.svelte';
	import { compareFieldItems, sidePattern } from './compare-field-items';
	import ExpectedChangeEditor from './ExpectedChangeEditor.svelte';
	import { expectItem, type ExpectTarget } from './expected-items';
	import type { MenuItem } from './menu';
	import {
		placeOf,
		sameCellValue,
		type MissedChange
	} from '@arbitrary-ui/core/infer/diff';
	import { notCompared, pivotDiffs } from './comparison';
	import ComparisonNotes from './ComparisonNotes.svelte';
	import {
		alwaysDiffering,
		type ComparedPlace
	} from '@arbitrary-ui/core/infer/compare-suggest';
	import { ruleOptions, sameUnder } from '@arbitrary-ui/core/infer/compare';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';

	/**
	 * Compares objects key by key (files opened together, environments, `view: "pivot"`), under
	 * the comparison's rules: the `compare` options, and what the reader turns on in its menu.
	 */
	let {
		value,
		shape: detected,
		path = [],
		fieldOptions,
		depth = 0
	}: {
		value: Record<string, unknown>;
		/** Holds the shape as detected, without the rules. */
		shape: Extract<Shape, { kind: 'table' }>;
		path?: Path;
		fieldOptions?: FieldOptions;
		depth?: number;
	} = $props();

	const s = settings();
	const rules = new ComparisonRules({
		settings: s,
		path: () => path,
		fieldOptions: () => fieldOptions,
		sides: 1
	});
	/** Lists line up by the rules (`unordered`, `by`) only when one says how. */
	const reordered = $derived(
		!!rules.current.unordered
			|| !!rules.current.by
			|| Object.values(rules.auiOptions).some(
				(h) => h.compare && (h.compare.unordered || h.compare.by)
			)
	);
	const shape = $derived.by(() => {
		if (!rules.rules || !reordered) return detected;
		const again = pivotShape(value, detected.pivot || 'differs', rules.rules);
		return again.kind === 'table'
			? withNotes(again, keyNoteAt(s, path))
			: detected;
	});
	/** Two sides have a patch from one to the other; three or more don't. */
	const sides = $derived(shape.columns.filter(isComparedColumn));
	/**
	 * Lists the Compare section for a pivot's line: the field it names, the values its sides hold apart
	 * from the first's, the pair the reader pointed at first.
	 */
	function compareItems(column: ColumnKey, row: Row['key'] | undefined) {
		if (row === undefined) return [];
		const at = shape.segments?.get(String(row)) ?? [String(row)];
		const field = at.at(-1);
		if (field === undefined || /^\d+$/.test(field)) return [];
		const line = shape.rows.find((r) => r.key === row);
		if (!line) return [];
		const [first, ...others] = sides;
		const pairs = others
			.map((c) => [line.cells[first], line.cells[c]] as const)
			.filter(([a, b]) => !sameUnder(a, b, rules.rules, at, true));
		return compareFieldItems({
			rules,
			field,
			here: placesOf(field) > 1 ? sidePattern(path, at) : undefined,
			label: keyLabel(field, s.format),
			pairs,
			focus: others.includes(column)
				? [line.cells[first], line.cells[column]]
				: undefined,
			under: ruleOptions(rules.rules?.(at)),
			loose: true,
			locale: s.format.locale
		}).concat(expectLine(line, at, field));
	}

	/** Lists a two-sided line's change as expected, or the one that is; none where its sides agree. */
	function expectLine(line: Row, at: string[], field: string): MenuItem[] {
		const [first, second] = sides;
		if (sides.length !== 2) return [];
		const from = line.cells[first];
		const to = line.cells[second];
		const place = placeOf(at);
		const was = !!rules.expected?.[place.key]?.[place.field];
		if (!was && sameUnder(from, to, undefined, [], true)) return [];
		return expectItem(
			rules,
			{ ...place, label: keyLabel(field, s.format) },
			from,
			to,
			(target) => (expecting = target)
		);
	}

	/** Counts the places a field name is at among the lines, a list's items counted as one place. */
	function placesOf(field: string): number {
		const places = shape.rows.flatMap((line) => {
			const at = shape.segments?.get(String(line.key)) ?? [String(line.key)];
			return at.at(-1) === field ? [sidePattern([], at)] : [];
		});
		return new Set(places).size;
	}

	/** Lists the fields that differ on every line they name, that have no rule of their own yet. */
	const alwaysDiffer = $derived.by(() => {
		const [first, ...others] = sides;
		if (!others.length) return [];
		const places: ComparedPlace[] = [];
		for (const line of shape.rows) {
			const at = shape.segments?.get(String(line.key)) ?? [String(line.key)];
			const field = at.at(-1);
			if (field === undefined || /^\d+$/.test(field)) continue;
			const a = line.cells[first];
			if (a !== null && typeof a === 'object') continue;
			places.push({
				field,
				differs: others.some(
					(c) => !sameUnder(a, line.cells[c], rules.rules, at, true)
				),
				values: [a, line.cells[others[0]]]
			});
		}
		return alwaysDiffering(places).filter(
			(f) => rules.fieldRule(f.field) === undefined
		);
	});

	/** Holds, per line, the cells a rule lets pass, each with the value on the side it is set against. */
	const passed = $derived.by(() => {
		if (!rules.rules || shape.pivot !== 'differs' || sides.length < 2) return;
		const [first, second] = sides;
		const raw = pivotDiffs(shape.rows, sides, 'differs');
		const ruled = pivotDiffs(
			shape.rows,
			sides,
			'differs',
			rules.rules,
			shape.segments
		);
		const compared = rules.rules;
		return new Map(
			shape.rows.flatMap((line) => {
				if (notCompared(line, compared, shape.segments)) return [];
				const kept = ruled.get(line.key);
				const cells = [...(raw.get(line.key) ?? [])].filter(
					(c) => !kept?.has(c)
				);
				if (!cells.length) return [];
				const against = (c: string) => line.cells[c === first ? second : first];
				return [
					[
						line.key,
						Object.fromEntries(cells.map((c) => [c, against(c)]))
					] as const
				];
			})
		);
	});

	/**
	 * Holds, for two sides, the lines that changed as an expected change says (each with its reason on
	 * both sides' cells), and the expected changes that didn't happen: kept by place, see placeOf.
	 */
	const expectedHere = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a derived value, built whole and never changed in place
		const met = new Map<Row['key'], Record<string, string | undefined>>();
		const missed: MissedChange[] = [];
		const expected = rules.expected;
		if (!expected || sides.length !== 2) return { met, missed };
		const [first, second] = sides;
		for (const line of shape.rows) {
			const at = shape.segments?.get(String(line.key)) ?? [String(line.key)];
			const { key, field } = placeOf(at);
			const e = expected[key]?.[field];
			if (!e || !sameCellValue(line.cells[first], e.from)) continue;
			if (sameCellValue(line.cells[second], e.to))
				met.set(line.key, { [first]: e.note, [second]: e.note });
			else missed.push({ ...e, key, field, now: line.cells[second] });
		}
		return { met, missed };
	});

	/** Remembers where the last menu opened, for the box an expected change is written in. */
	let menuAt = $state({ x: 0, y: 0 });
	/** Holds the expected change being written: on which place and field, from what to what. */
	let expecting = $state<ExpectTarget>();

	const compared = (): Compared => {
		const [before, after] = sides;
		return {
			before,
			after,
			...splitExpected(
				valueChanges(value[before], value[after], rules.rules),
				rules.expected
			)
		};
	};
</script>

<div
	class="pivot-view"
	oncontextmenucapture={(e) => (menuAt = { x: e.clientX, y: e.clientY })}
>
	<ComparisonNotes
		missed={expectedHere.missed}
		passed={passed?.size ?? 0}
		fields={alwaysDiffer}
		{rules}
	/>
	<TableView
		columns={shape.columns}
		rows={shape.rows}
		pivot={shape.pivot}
		segments={shape.segments}
		labels={shape.labels}
		compareRules={rules.rules}
		{path}
		{fieldOptions}
		{depth}
		{compareItems}
		{passed}
		expected={expectedHere.met}
	>
		{#snippet comparisonMenu()}
			<CompareMenu {rules} />
			{#if sides.length === 2}<CopyDifferences {compared} />{/if}
		{/snippet}
	</TableView>
	{#if expecting}
		<ExpectedChangeEditor
			{rules}
			target={expecting}
			x={menuAt.x}
			y={menuAt.y}
			onclose={() => (expecting = undefined)}
		/>
	{/if}
</div>

<style>
	/* Holds the view's parts only to know where a menu opened: it lays out nothing itself. */
	.pivot-view {
		display: contents;
	}
</style>
