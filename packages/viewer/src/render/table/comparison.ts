// Finds what a table marks when it compares: what a diff or a pivot says of each item and cell, a
// pivot's cells that disagree or are missing, and how a value moved between two versions of the rows.
import type {
	ColumnKey,
	PivotKind,
	Row,
	RowKey
} from '@arbitrary-ui/core/infer/shape';
import { differingCells } from '@arbitrary-ui/core/infer/table';
import { sameUnder, type CompareRules } from '@arbitrary-ui/core/infer/compare';
import type { WrittenPair } from '@arbitrary-ui/core/infer/values/written-digits';
import {
	placeOf,
	sameCellValue,
	type MissedChange,
	type TableDiff
} from '@arbitrary-ui/core/infer/diff';
import type { ExpectedChanges } from '@arbitrary-ui/core/infer/aui';
import {
	alwaysDiffering,
	type ComparedPlace
} from '@arbitrary-ui/core/infer/compare-suggest';
import type { Delta } from './table-view';

type Cells = Record<string, unknown>;

/**
 * Answers what a comparison says of a table's items and cells: built once by DiffView or PivotView
 * (diffComparison, pivotComparison), handed whole through TableView to the models that mark cells.
 */
export interface Comparison {
	/** Says what built it: a diff pairs the items of two lists, a pivot sets sides beside each other in a line. */
	readonly kind: 'diff' | 'pivot';
	/** Says which side alone holds the item (diff); none when both do. */
	onlyIn(key: RowKey): 'before' | 'after' | undefined;
	/** Gives the item's changed cells as they were, an expected change's included (diff). */
	before(key: RowKey): Cells | undefined;
	/** Gives a changed item whole as the first file has it, for formulas to be worked out on (diff). */
	firstItem(key: RowKey): Cells | undefined;
	/** Tells whether the rules compare the line at all (pivot): one they leave out is shown, never a difference. */
	isCompared(key: RowKey): boolean;
	/** Gives how the rules tell two values on the line apart (pivot); none without rules: as written. */
	sameAt(
		key: RowKey
	): ((a: unknown, b: unknown, written?: WrittenPair) => boolean) | undefined;
	/** Tells whether a cell changed: it has a value from before. */
	changed(key: RowKey, c: ColumnKey): boolean;
	/** Gives the value a cell differs from where a rule lets it pass; none where no rule does. */
	passed(key: RowKey, c: ColumnKey): { other: unknown } | undefined;
	/** Gives the expected change a cell met, with its note; none where it met none. */
	expected(key: RowKey, c: ColumnKey): { note: string | undefined } | undefined;
	/** Counts the items with a difference a rule lets pass. */
	readonly passedCount: number;
	/** Lists the expected changes that didn't happen. */
	readonly missed: MissedChange[];
	/** Returns a copy whose `before` holds these cells too: computed columns' values that changed. */
	withBefore(extra: Map<RowKey, Cells>): Comparison;
}

/** Holds what a Comparison answers from, by item. */
interface Parts {
	kind: Comparison['kind'];
	before: Map<RowKey, Cells>;
	first: Map<RowKey, Cells>;
	onlyIn: Map<RowKey, 'before' | 'after'>;
	passed: Map<RowKey, Cells>;
	expected: Map<RowKey, Record<string, string | undefined>>;
	missed: MissedChange[];
	isCompared: (key: RowKey) => boolean;
	sameAt: Comparison['sameAt'];
}

/** Builds the Comparison that answers from `p`. */
function comparisonOf(p: Parts): Comparison {
	const has = <T>(
		m: Map<RowKey, Record<string, T>>,
		key: RowKey,
		c: string
	) => {
		const cells = m.get(key);
		return cells && Object.hasOwn(cells, c) ? cells : undefined;
	};
	return {
		kind: p.kind,
		onlyIn: (key) => p.onlyIn.get(key),
		before: (key) => p.before.get(key),
		firstItem: (key) => p.first.get(key),
		isCompared: p.isCompared,
		sameAt: p.sameAt,
		changed: (key, c) => !!has(p.before, key, c),
		passed: (key, c) => {
			const cells = has(p.passed, key, c);
			return cells && { other: cells[c] };
		},
		expected: (key, c) => {
			const cells = has(p.expected, key, c);
			return cells && { note: cells[c] };
		},
		passedCount: p.passed.size,
		missed: p.missed,
		withBefore(extra) {
			if (!extra.size) return this;
			const before = new Map(p.before);
			for (const [key, cells] of extra)
				before.set(key, { ...before.get(key), ...cells });
			return comparisonOf({ ...p, before });
		}
	};
}

/** Picks each of `cells` from `from`, keyed by name. */
const pick = (from: Cells | undefined, cells: readonly string[]): Cells =>
	Object.fromEntries(cells.map((c) => [c, from?.[c]]));

/**
 * Builds what a diff of two lists says of each item: what changed from what, what a rule let pass,
 * which expected changes it met (their notes from `expected`), which side alone holds it.
 */
export function diffComparison(
	diff: TableDiff,
	expected?: ExpectedChanges
): Comparison {
	const touched = diff.rows.filter(
		(r) => r.changed.length || r.expected.length
	);
	return comparisonOf({
		kind: 'diff',
		before: new Map(
			touched.map((r) => [r.key, pick(r.before, [...r.changed, ...r.expected])])
		),
		first: new Map(
			touched.flatMap((r) => (r.before ? [[r.key, r.before] as const] : []))
		),
		onlyIn: new Map(
			diff.rows
				.filter((r) => r.status === 'added' || r.status === 'removed')
				.map((r) => [r.key, r.status === 'added' ? 'after' : 'before'] as const)
		),
		passed: new Map(
			diff.rows
				.filter((r) => r.passed.length)
				.map((r) => [r.key, pick(r.before, r.passed)])
		),
		expected: new Map(
			diff.rows
				.filter((r) => r.expected.length)
				.map((r) => [
					r.key,
					Object.fromEntries(
						r.expected.map((c) => [c, expected?.[String(r.key)]?.[c]?.note])
					)
				])
		),
		missed: diff.missed,
		isCompared: () => true,
		sameAt: () => undefined
	});
}

/**
 * Builds what a pivot says of each line under the comparison's `rules`: whether they compare it,
 * which cells a rule let pass (with the other side's value), and, for two sides, which expected
 * changes it met or missed. A line's place in each side comes from `segments`.
 */
export function pivotComparison(p: {
	rows: Row[];
	/** Lists the sides, the columns compared, in order: the first is before. */
	sides: ColumnKey[];
	kind: PivotKind;
	segments?: Map<string, string[]>;
	rules?: CompareRules;
	expected?: ExpectedChanges;
}): Comparison {
	const { rows, sides, kind, segments, rules, expected } = p;
	const isCompared = (key: RowKey) =>
		!rules || rules(segmentsOf(segments, key)).compared;
	const sameAt = (key: RowKey) => {
		if (!rules) return undefined;
		const at = segmentsOf(segments, key);
		return (a: unknown, b: unknown, written?: WrittenPair) =>
			sameUnder(a, b, rules, at, true, written);
	};
	const [first, second] = sides;

	const passed = new Map<RowKey, Cells>();
	if (rules && kind === 'differs' && sides.length >= 2) {
		const raw = pivotDiffs(rows, sides, 'differs');
		const ruled = pivotDiffs(rows, sides, 'differs', { isCompared, sameAt });
		for (const line of rows) {
			if (!isCompared(line.key)) continue;
			const kept = ruled.get(line.key);
			const cells = [...(raw.get(line.key) ?? [])].filter((c) => !kept?.has(c));
			if (cells.length)
				passed.set(
					line.key,
					Object.fromEntries(
						cells.map((c) => [c, line.cells[c === first ? second : first]])
					)
				);
		}
	}

	const met = new Map<RowKey, Record<string, string | undefined>>();
	const missed: MissedChange[] = [];
	if (expected && sides.length === 2)
		for (const line of rows) {
			const { key, field } = placeOf(segmentsOf(segments, line.key));
			const e = expected[key]?.[field];
			if (!e || !sameCellValue(line.cells[first], e.from)) continue;
			if (sameCellValue(line.cells[second], e.to))
				met.set(line.key, { [first]: e.note, [second]: e.note });
			else missed.push({ ...e, key, field, now: line.cells[second] });
		}

	return comparisonOf({
		kind: 'pivot',
		before: new Map(),
		first: new Map(),
		onlyIn: new Map(),
		passed,
		expected: met,
		missed,
		isCompared,
		sameAt
	});
}

/** Finds where a line sits in each side of the comparison: its `segments` entry, else its key alone. */
export const segmentsOf = (
	segments: Map<string, string[]> | undefined,
	key: RowKey
): string[] => segments?.get(String(key)) ?? [String(key)];

/**
 * Finds, per row, the cells worth a look. A `differs` pivot flags values that disagree with the
 * majority, as the `comparison` tells them apart; a `missing` pivot (translations) flags the
 * columns lacking the key.
 */
export function pivotDiffs(
	rows: Row[],
	valueColumns: ColumnKey[],
	kind: PivotKind,
	comparison?: Pick<Comparison, 'isCompared' | 'sameAt'>
): Map<RowKey, Set<string>> {
	const none = new Set<string>();
	return new Map(
		rows.map((r) => {
			if (kind === 'missing')
				return [r.key, new Set(valueColumns.filter((c) => !(c in r.cells)))];
			if (comparison && !comparison.isCompared(r.key)) return [r.key, none];
			return [
				r.key,
				differingCells(r, valueColumns, comparison?.sameAt(r.key))
			];
		})
	);
}

/**
 * Lists the fields that differ wherever they are compared and look like what changes by itself,
 * leaving out those `rules` already has a rule for.
 */
export const fieldsAlwaysDiffering = (
	places: readonly ComparedPlace[],
	rules: { fieldRule(name: string): unknown }
) =>
	alwaysDiffering(places).filter((f) => rules.fieldRule(f.field) === undefined);

/** Counts the rows with at least one flagged cell. */
export const flaggedCount = (diffs: Map<RowKey, Set<string>>) =>
	[...diffs.values()].filter((d) => d.size).length;

/** Formats how much a number moved, signed, its size as `format` writes it; none when it didn't. */
export function signedChange(
	old: unknown,
	now: unknown,
	format: (size: number) => string
): Delta | undefined {
	if (typeof old !== 'number' || typeof now !== 'number') return undefined;
	const d = now - old;
	if (!d) return undefined;
	return { text: `${d > 0 ? '+' : '−'}${format(Math.abs(d))}`, up: d > 0 };
}
