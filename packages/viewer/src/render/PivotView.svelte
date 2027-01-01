<script lang="ts">
	import {
		type FieldOptions,
		type Path,
		optionsAt
	} from '@arbitrary-ui/core/infer/aui';
	import {
		comparesLanguages,
		isComparedColumn,
		pivotShape,
		withNotes,
		type ColumnKey,
		type Row,
		type Shape
	} from '@arbitrary-ui/core/infer/shape';
	import { ComparisonRules } from './table/comparison-rules.svelte';
	import CompareMenu from './table/CompareMenu.svelte';
	import CopyDifferences from './table/CopyDifferences.svelte';
	import {
		comparedObjects,
		pivotKeyNotes
	} from '@arbitrary-ui/core/infer/patch';
	import { keyNoteAt, settings } from './context';
	import TableView from './table/TableView.svelte';
	import { placeInPivot } from './table/cells';
	import {
		compareFieldItems,
		matchItemsLine,
		sidePattern
	} from './table/compare-field-items';
	import { listKeys } from '@arbitrary-ui/core/infer/list-keys';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import ExpectedChangeEditor from './table/ExpectedChangeEditor.svelte';
	import { expectItem, type ExpectTarget } from './table/expected-items';
	import type { MenuItem } from './menu';
	import { ExpectedPlaces } from '@arbitrary-ui/core/infer/expected-places';
	import {
		fieldsAlwaysDiffering,
		lineAt,
		pivotComparison
	} from './table/comparison';
	import ComparisonNotes from './table/ComparisonNotes.svelte';
	import type { ComparedPlace } from '@arbitrary-ui/core/infer/compare-suggest';
	import { ruleOptions, sameUnder } from '@arbitrary-ui/core/infer/compare';
	import { writtenPair } from '@arbitrary-ui/core/infer/values/written-digits';
	import { pivotLabels } from './table/comparison-labels';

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
		sides: 1,
		values: () => Object.values(value)
	});
	/** Lists line up by the rules (`unordered`, `by`) only when one says how. */
	const reordered = $derived(
		rules.matchesOtherwise
			|| !!rules.current.unordered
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
	/** Names its fields, for its menus and notes. */
	const labels = $derived(pivotLabels(s, path, value, shape));
	/** Two sides have a patch from one to the other; three or more don't. */
	const sides = $derived(shape.columns.filter(isComparedColumn));
	/** Guesses what the items of lists inside the sides match by. */
	const keys = $derived(
		listKeys(
			() => [sides.map((c) => value[c])],
			rules.rules,
			comparesLanguages(value)
		)
	);
	/** Finds the expected changes among two sides' values. */
	const expected = $derived(
		new ExpectedPlaces(
			rules.expected,
			[value[sides[0]], value[sides[1]]],
			rules.rules,
			keys
		)
	);
	/** Tells whether two sides hold the same on a line, under the rules. */
	const sameOn = (line: Row, a: ColumnKey, b: ColumnKey) =>
		sameUnder(line.cells[a], line.cells[b], rules.rules, {
			...lineAt(shape, line.key),
			loose: true,
			written: writtenPair(line.cells, a, line.cells, b),
			keys
		});
	/**
	 * Lists the Compare section for a pivot's line: the field it names, the values its sides hold apart
	 * from the first's, the pair the reader pointed at first.
	 */
	function compareItems(column: ColumnKey, row: Row['key'] | undefined) {
		if (row === undefined) return [];
		const at = lineAt(shape, row);
		const field = at.path.at(-1);
		if (typeof field !== 'string') return [];
		const line = shape.rows.find((r) => r.key === row);
		if (!line) return [];
		const [first, ...others] = sides;
		const pairs = others
			.filter((c) => !sameOn(line, first, c))
			.map((c) => [line.cells[first], line.cells[c]] as const);
		return compareFieldItems({
			rules,
			field,
			here: placesOf(field) > 1 ? sidePattern(path, at.path) : undefined,
			label: labels.lineLabel(row),
			everywhere: labels.nameLabel(field),
			pairs,
			focus: others.includes(column)
				? [line.cells[first], line.cells[column]]
				: undefined,
			under: ruleOptions(rules.rules?.(at.path, at.named)),
			loose: true,
			locale: s.format.locale
		}).concat(listItems(row, at.path), expectLine(line, at));
	}

	/** Lists what the items of the list the line `row` is in match by, headed by the list's name; none outside a list. */
	function listItems(row: Row['key'], at: Path): MenuItem[] {
		const item = at.findLastIndex((p) => typeof p === 'number');
		if (item < 0) return [];
		const inside = at.slice(0, item);
		const name = inside.at(-1);
		const label = (f: string) =>
			labels.besideLabel(row, at.length - item - 1, f);
		if (typeof name !== 'string')
			return inside.length
				? []
				: [
						matchItemsLine(rules, { path: inside, key: undefined, keys }, label)
					];
		const onName = rules.fieldRule(name) !== undefined || listsNamed(name) < 2;
		const key = onName ? name : sidePattern(path, inside);
		return [
			{ separator: true },
			{
				heading: t('compare.fieldHeading', {
					field: labels.lineLabel(row, at.length - item)
				})
			},
			matchItemsLine(rules, { path: inside, key, keys }, label)
		];
	}

	/** Counts the places a name is at above the lines, a list's items counted as one place. */
	function listsNamed(name: string): number {
		const places = shape.rows.flatMap((line) => {
			const { path: at } = lineAt(shape, line.key);
			return at.flatMap((p, i) =>
				p === name ? [sidePattern([], at.slice(0, i + 1))] : []
			);
		});
		return new Set(places).size;
	}

	/** Lists a two-sided line's change as expected, or the one that is; none where its sides agree. */
	function expectLine(line: Row, at: ReturnType<typeof lineAt>): MenuItem[] {
		const [first, second] = sides;
		if (sides.length !== 2) return [];
		const from = line.cells[first];
		const to = line.cells[second];
		const was = expected.at(at.path, from);
		const place = was ?? expected.place(at.path);
		if (
			!was
			&& sameUnder(from, to, undefined, {
				path: at.path,
				written: writtenPair(line.cells, first, line.cells, second),
				keys
			})
		)
			return [];
		return expectItem(
			rules,
			{ key: place.key, field: place.field, label: labels.lineLabel(line.key) },
			from,
			to,
			(target) => (expecting = target)
		);
	}

	/** Counts the places a field name is at among the lines, a list's items counted as one place. */
	function placesOf(field: string): number {
		const places = shape.rows.flatMap((line) => {
			const { path: at } = lineAt(shape, line.key);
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
			const at = lineAt(shape, line.key);
			const field = at.path.at(-1);
			if (typeof field !== 'string') continue;
			const a = line.cells[first];
			if (a !== null && typeof a === 'object') continue;
			places.push({
				field,
				differs: others.some((c) => !sameOn(line, first, c)),
				values: [a, line.cells[others[0]]]
			});
		}
		return fieldsAlwaysDiffering(places, rules);
	});

	/**
	 * Holds what the comparison says of each line under its rules: which it leaves out, which cells a
	 * rule lets pass, which expected changes it met or missed.
	 */
	const comparison = $derived(
		pivotComparison({
			rows: shape.rows,
			sides,
			kind: shape.pivot || 'differs',
			segments: shape.segments,
			placed: shape.placed,
			rules: rules.rules,
			expected: rules.expected && expected,
			keys
		})
	);

	/** Holds what the comparison is under, for what it says beside its table. */
	const under = $derived({
		at: path,
		auiOptions: rules.auiOptions,
		rules: rules.rules
	});

	/** Remembers where the last menu opened, for the box an expected change is written in. */
	let menuAt = $state({ x: 0, y: 0 });
	/** Holds the expected change being written: on which place and field, from what to what. */
	let expecting = $state<ExpectTarget>();

	/** Lists the differences between two sides, for Copy differences. */
	const compared = () => {
		const [before, after] = sides;
		return comparedObjects(keys, {
			...under,
			names: [before, after],
			values: [value[before], value[after]],
			expected: rules.expected,
			optionsAt: (at) => optionsAt(s, [...path, ...at])
		});
	};
</script>

<!-- Notes where a menu inside opens. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="pivot-view"
	oncontextmenucapture={(e) => (menuAt = { x: e.clientX, y: e.clientY })}
>
	<ComparisonNotes
		{comparison}
		{path}
		fields={alwaysDiffer}
		keyNotes={pivotKeyNotes(value, under, labels.nameLabel)}
		{rules}
		label={labels.nameLabel}
	/>
	<TableView
		columns={shape.columns}
		rows={shape.rows}
		pivot={shape.pivot}
		segments={shape.segments}
		placeOf={placeInPivot(shape.places, path)}
		labels={shape.labels}
		{comparison}
		{path}
		{fieldOptions}
		{depth}
		{compareItems}
	>
		{#snippet comparisonMenu()}
			<CompareMenu
				{rules}
				label={labels.nameLabel}
			/>
			{#if sides.length === 2}<CopyDifferences {compared} />{/if}
		{/snippet}
	</TableView>
	<ExpectedChangeEditor
		{rules}
		bind:target={expecting}
		at={menuAt}
	/>
</div>

<style>
	/* Holds the view's parts only to know where a menu opened: it lays out nothing itself. */
	.pivot-view {
		display: contents;
	}
</style>
