// Finds what a table marks when it compares: what a diff or a pivot says of each item and cell, a
// pivot's cells that disagree or are missing, and how a value moved between two versions of the rows.
import type {
	ColumnKey,
	PivotKind,
	Row,
	RowKey
} from '@arbitrary-ui/core/infer/shape';
import { missingTexts } from '@arbitrary-ui/core/infer/plural-forms';
import {
	keepWritten,
	writtenPair
} from '@arbitrary-ui/core/infer/values/written-digits';
import {
	differingCells,
	sameUnder,
	type CompareRules
} from '@arbitrary-ui/core/infer/compare';
import type { WrittenPair } from '@arbitrary-ui/core/infer/values/written-digits';
import {
	sameCellValue,
	type MissedChange,
	type TableDiff
} from '@arbitrary-ui/core/infer/diff';
import type { ExpectedChanges, Path } from '@arbitrary-ui/core/infer/aui';
import type { ExpectedPlaces } from '@arbitrary-ui/core/infer/expected-places';
import type { ListKeys } from '@arbitrary-ui/core/infer/list-keys';
import {
	alwaysDiffering,
	type ComparedPlace
} from '@arbitrary-ui/core/infer/compare-suggest';
import { withValue, type Formatted } from '@arbitrary-ui/core/infer/values';
import { numberFormat } from '@arbitrary-ui/core/i18n/intl';
import type { Delta } from './table-view';
import { own } from '@arbitrary-ui/core/infer/record';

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
	/** Counts the lines whose values read the same but aren't, `1` and `"1"`, which don't count as different (pivot). */
	readonly sameText: number;
	/** Tells whether all that is compared is the same, with no rule letting anything pass. */
	readonly alike: boolean;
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
	sameText: number;
	alike: boolean;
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
		sameText: p.sameText,
		alike: p.alike,
		missed: p.missed,
		withBefore(extra) {
			if (!extra.size) return this;
			const before = new Map(p.before);
			for (const [key, cells] of extra) {
				const own = before.get(key);
				const all = { ...own, ...cells };
				if (own) keepWritten(own, all);
				before.set(key, all);
			}
			return comparisonOf({ ...p, before });
		}
	};
}

/** Picks each of `cells` from `from`, keyed by name. */
function pick(from: Cells | undefined, cells: readonly string[]): Cells {
	const out = Object.fromEntries(cells.map((c) => [c, from?.[c]]));
	if (from) keepWritten(from, out);
	return out;
}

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
						r.expected.map((c) => [
							c,
							own(expected?.[String(r.key)] ?? {}, c)?.note
						])
					)
				])
		),
		missed: diff.missed,
		sameText: 0,
		alike:
			diff.rows.every((r) => r.status === 'same' && !r.passed.length)
			&& !diff.notCompared.length
			&& diff.columns.every((c) => c.side === 'both'),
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
	/** Holds each line's path with list items by their place (pivotShape's `placed`). */
	placed?: Map<string, Path>;
	rules?: CompareRules;
	expected?: ExpectedPlaces;
	/** Gives what the items of the lists inside match by, as the lines were made with (listKeys). */
	keys?: ListKeys;
}): Comparison {
	const { rows, sides, kind, rules, expected, keys } = p;
	const at = (key: RowKey) => lineAt(p, key);
	const isCompared = (key: RowKey) => {
		const { path, named } = at(key);
		return !rules || rules(path, named).compared;
	};
	const sameWith = (under: CompareRules | undefined) => (key: RowKey) => {
		if (!under && !keys) return undefined;
		const line = at(key);
		return (a: unknown, b: unknown, written?: WrittenPair) =>
			sameUnder(a, b, under, { ...line, loose: true, written, keys });
	};
	const sameAt = sameWith(rules);
	const [first, ...others] = sides;
	const [second] = others;

	const passed = new Map<RowKey, Cells>();
	if (rules && kind === 'differs' && sides.length >= 2) {
		const raw = pivotDiffs(rows, sides, 'differs', {
			isCompared: () => true,
			sameAt: sameWith(undefined)
		});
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

	let sameText = 0;
	let alike = kind === 'differs';
	for (const line of kind === 'differs' ? rows : []) {
		/** Compares the first side's value with every other's; one a side lacks is no value. */
		const same = (under: CompareRules | undefined) =>
			others.every(
				(c) =>
					Object.hasOwn(line.cells, c) === Object.hasOwn(line.cells, first)
					&& sameUnder(line.cells[first], line.cells[c], under, {
						...at(line.key),
						written: writtenPair(line.cells, first, line.cells, c),
						keys
					})
			);
		if (same(undefined)) continue;
		alike = false;
		const flagged = differingCells(line, sides, sameAt(line.key)).size;
		if (!flagged && isCompared(line.key) && !same(rules)) sameText++;
	}

	const met = new Map<RowKey, Record<string, string | undefined>>();
	if (expected && sides.length === 2)
		for (const line of rows) {
			const [a, b] = [line.cells[first], line.cells[second]];
			const e = metAt(expected, at(line.key), a, b, rules, keys);
			if (e) met.set(line.key, { [first]: e.note, [second]: e.note });
		}

	return comparisonOf({
		kind: 'pivot',
		before: new Map(),
		first: new Map(),
		onlyIn: new Map(),
		passed,
		expected: met,
		missed: sides.length === 2 ? (expected?.missed() ?? []) : [],
		sameText,
		alike,
		isCompared,
		sameAt
	});
}

/**
 * Finds the expected change a line met: its own, or those of the items that differ in a list the line shows
 * whole, all of them. Undefined where it met none.
 */
function metAt(
	expected: ExpectedPlaces,
	line: { path: Path; named: string[] },
	a: unknown,
	b: unknown,
	rules: CompareRules | undefined,
	keys: ListKeys | undefined
): { note: string | undefined } | undefined {
	const own = expected.at(line.path, a);
	if (own && sameCellValue(b, own.to)) return { note: own.note };
	if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
		return undefined;
	const notes: (string | undefined)[] = [];
	for (const [i, item] of a.entries()) {
		const path = [...line.path, i];
		const now: unknown = b[i];
		const written = writtenPair(a, i, b);
		if (sameUnder(item, now, rules, { path, written, keys })) continue;
		const e = expected.at(path, item);
		if (!e || !sameCellValue(now, e.to)) return undefined;
		notes.push(e.note);
	}
	const said = [...new Set(notes.filter((n) => n !== undefined))];
	return notes.length
		? { note: said.length ? said.join('\n') : undefined }
		: undefined;
}

/** Finds where a line sits in each side of the comparison: its `segments` entry, else its key alone. */
export const segmentsOf = (
	segments: Map<string, string[]> | undefined,
	key: RowKey
): string[] => segments?.get(String(key)) ?? [String(key)];

/** Finds where a line sits inside a side: list items by their place, and by their names. */
export function lineAt(
	pivot: { segments?: Map<string, string[]>; placed?: Map<string, Path> },
	key: RowKey
): { path: Path; named: string[] } {
	const named = segmentsOf(pivot.segments, key);
	return { path: pivot.placed?.get(String(key)) ?? named, named };
}

/**
 * Finds, per row, the cells worth a look. A `differs` pivot flags values that disagree with the
 * majority, as the `comparison` tells them apart; a `missing` pivot (translations) flags the
 * languages lacking the text (missingTexts, which `segments` gives each row's key as its steps).
 */
export function pivotDiffs(
	rows: Row[],
	valueColumns: ColumnKey[],
	kind: PivotKind,
	comparison?: Pick<Comparison, 'isCompared' | 'sameAt'>,
	segments?: (key: RowKey) => readonly string[]
): Map<RowKey, Set<string>> {
	if (kind === 'missing') return missingTexts(rows, valueColumns, segments);
	const none = new Set<string>();
	return new Map(
		rows.map((r) => {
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

/**
 * Writes a value that differs from one it is set against and shows alike, as 12,345 and 12,346 do in thousands, with
 * the value itself: `12 · 12,345`. The text as it is where none of `others` shows so.
 */
export function toldApart(
	value: unknown,
	shown: Pick<Formatted, 'text' | 'kind'>,
	others: readonly { value: unknown; text: string }[],
	locale: string | undefined
): string {
	const { text, kind } = shown;
	if (typeof value !== 'number' && kind !== 'duration') return text;
	if (!others.some((o) => o.value !== value && o.text === text)) return text;
	const whole =
		typeof value === 'number'
			? numberFormat(locale, { maximumFractionDigits: 20 }).format(value)
			: String(value);
	return whole === text ? text : withValue(text, whole);
}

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
