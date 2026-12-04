import { stringify } from './json';
import { listOf, t } from '../i18n/language.svelte';
import { bucketKey } from './shapes/buckets';
import { fold } from './fold';
import { isEmpty } from './guards';
import { isPrimitive, summarize, type Row } from './shape';
import {
	EMPTY_KINDS,
	type EmptyKind,
	type FilterOption,
	type FilterValue
} from './aui';
import {
	compareTextIn,
	valueText,
	scaledAmount,
	type ColumnKind,
	type ValueText
} from './table';
import { toDate } from './values/dates';

/**
 * Describes per-column filters, like a spreadsheet's AutoFilter: a checklist of values for text, a range
 * for numbers, a from/to day for dates. Rows pass when every filtered column matches.
 */
export type ColumnFilter =
	/** Keeps these values, by their raw text; `''` keeps empty cells. */
	| { kind: 'values'; keep: Set<ValueText> }
	/** Keeps numbers between the bounds, but not those in `except`. */
	| { kind: 'range'; min?: number; max?: number; except?: number[] }
	/**
	 * Keeps inclusive calendar days as `yyyy-mm-dd`, in the display time zone, but not the days in
	 * `except`.
	 */
	| { kind: 'dates'; from?: string; to?: string; except?: string[] }
	/** Matches any of these terms, in the value (or equal to it, `exact`), ignoring case. */
	| { kind: 'match'; terms: string[]; exact: boolean }
	/** Keeps rows whose value appears more than once in the column: the find in an ID column. */
	| { kind: 'duplicates' }
	/** Keeps empty cells, of these kinds only when `of` is set (see emptyKind). */
	| { kind: 'empty'; of?: EmptyKind[] }
	/** Keeps cells that hold something: none of the empty kinds. */
	| { kind: 'notEmpty' };

export { EMPTY_KINDS, type EmptyKind };

export function emptyKind(v: unknown): EmptyKind | undefined {
	if (v === undefined) return 'missing';
	if (v === null) return 'null';
	if (v === '') return 'emptyString';
	return undefined;
}

/** Counts how many cells of a column are empty, by kind, and how many hold something. */
export type EmptyCounts = Record<EmptyKind | 'filled', number>;

export function emptyCounts(rows: Row[], column: string): EmptyCounts {
	const out: EmptyCounts = {
		missing: 0,
		null: 0,
		emptyString: 0,
		filled: 0
	};
	for (const r of rows) out[emptyKind(r.cells[column]) ?? 'filled']++;
	return out;
}

/**
 * Turns an empty or not-empty filter into the checklist it amounts to, so ticking a value in the list
 * starts from what the filter keeps; returns any other filter as it is.
 */
export function asChecklist(
	f: ColumnFilter | undefined,
	all: readonly ValueText[]
): ColumnFilter | undefined {
	if (f?.kind === 'empty')
		return { kind: 'values', keep: new Set(['' as ValueText]) };
	if (f?.kind === 'notEmpty')
		return { kind: 'values', keep: new Set(all.filter((k) => k !== '')) };
	return f;
}

/** Keys a value a filter option names as the filter does: its raw text, `''` for an empty cell. */
const keyOf = (v: FilterValue) => (v === null ? '' : valueText(v)) as ValueText;

/**
 * Reads an aui file's filter for a column. `except` alone goes by what the column holds: numbers
 * and days left out of a range filter, any other value out of the checklist, which then keeps
 * the column's other values (`all`, asked for only then).
 */
export function filterFromOption(
	h: FilterOption,
	kind: ColumnKind,
	all: () => readonly ValueText[]
): ColumnFilter | undefined {
	if (h === 'duplicates') return { kind: 'duplicates' };
	if (h === 'empty') return { kind: 'empty' };
	if (h === 'notEmpty') return { kind: 'notEmpty' };
	if (Array.isArray(h)) return { kind: 'values', keep: new Set(h.map(keyOf)) };
	if (h.empty) return { kind: 'empty', of: h.empty };
	if (h.contains)
		return {
			kind: 'match',
			terms: h.contains,
			exact: false
		};
	if (h.equals)
		return {
			kind: 'match',
			terms: h.equals,
			exact: true
		};
	const numbers = h.except?.filter((x): x is number => typeof x === 'number');
	const days = h.except?.filter((x): x is string => typeof x === 'string');
	if (h.min !== undefined || h.max !== undefined)
		return {
			kind: 'range',
			min: h.min,
			max: h.max,
			except: numbers
		};
	if (h.from !== undefined || h.to !== undefined)
		return {
			kind: 'dates',
			from: h.from,
			to: h.to,
			except: days
		};
	if (!h.except?.length) return undefined;
	if (kind === 'measure') return { kind: 'range', except: numbers };
	if (kind === 'date') return { kind: 'dates', except: days };
	const out = new Set(h.except.map(keyOf));
	return { kind: 'values', keep: new Set(all().filter((k) => !out.has(k))) };
}

/**
 * Writes a filter as an aui file does, what filterFromOption reads back. A checklist is written as
 * the values it keeps, or as `except` when that names fewer of the column's values (`all`).
 */
export function optionFromFilter(
	f: ColumnFilter,
	all: readonly ValueText[]
): FilterOption | undefined {
	const value = (k: ValueText): FilterValue => (k === '' ? null : k);
	switch (f.kind) {
		case 'values': {
			if (!f.keep.size) return undefined;
			const left = all.filter((k) => !f.keep.has(k));
			return left.length < f.keep.size
				? { except: left.map(value) }
				: [...f.keep].map(value);
		}
		case 'range':
		case 'dates': {
			const out = Object.fromEntries(
				Object.entries(f).filter(
					([k, v]) =>
						k !== 'kind' && v !== undefined && !(Array.isArray(v) && !v.length)
				)
			);
			return Object.keys(out).length ? out : undefined;
		}
		case 'match':
			return f.exact ? { equals: f.terms } : { contains: f.terms };
		case 'duplicates':
			return 'duplicates';
		case 'empty':
			return f.of ? { empty: f.of } : 'empty';
		case 'notEmpty':
			return 'notEmpty';
	}
}

/** Splits pasted text into terms: one per line, comma or space, e.g. a list of IDs. */
export function splitTerms(text: string): string[] {
	return text
		.split(/[\s,;]+/)
		.map((t) => t.trim())
		.filter(Boolean);
}

/**
 * Decides whether a column is one where nearly every value is distinct (IDs, order numbers): a checklist of all of
 * them is useless, so its filter finds values and duplicates instead.
 */
export function isMostlyUnique(distinct: number, rows: number): boolean {
	return distinct > 50 && distinct >= rows * 0.9;
}

export function matchesFilter(
	v: unknown,
	f: ColumnFilter,
	timeZone?: string
): boolean {
	switch (f.kind) {
		case 'values':
			// Nothing ticked is a step on the way ("clear all, then tick one"), not a wish to
			// see no rows: it filters nothing.
			return !f.keep.size || f.keep.has(valueKey(v));
		case 'range': {
			// A list of objects goes by how many it holds, as its cell reads.
			const n = scaledAmount(v);
			// Leaving values out, with no bounds, keeps the cells that hold no number.
			if (n === undefined) return f.min === undefined && f.max === undefined;
			return (
				(f.min === undefined || n >= f.min)
				&& (f.max === undefined || n <= f.max)
				&& !f.except?.includes(n)
			);
		}
		case 'dates': {
			const d = toDate(v);
			if (!d) return !f.from && !f.to;
			const day = bucketKey(d, 'day', timeZone);
			return (
				(!f.from || day >= f.from)
				&& (!f.to || day <= f.to)
				&& !f.except?.includes(day)
			);
		}
		case 'match': {
			if (isEmpty(v)) return false;
			const text = valueText(v);
			return f.terms.some((t) =>
				f.exact
					? text.toLowerCase() === t.toLowerCase()
					: fold(text).includes(fold(t))
			);
		}
		case 'duplicates':
			// Needs the whole column; applyFilters answers it.
			return true;
		case 'empty': {
			const k = emptyKind(v);
			return !!k && (!f.of || f.of.includes(k));
		}
		case 'notEmpty':
			return !isEmpty(v);
	}
}

/** Finds the raw texts that occur more than once in a column. */
export function duplicateKeys(rows: Row[], column: string): Set<string> {
	const seen = new Set<string>();
	const twice = new Set<string>();
	for (const r of rows) {
		const v = r.cells[column];
		if (isEmpty(v)) continue;
		const k = valueText(v);
		if (seen.has(k)) twice.add(k);
		else seen.add(k);
	}
	return twice;
}

/** Decides whether a filter keeps everything: an empty checklist, as above. */
export const filtersNothing = (f: ColumnFilter) =>
	f.kind === 'values' && f.keep.size === 0;

/** Decides whether two filters keep the same rows the same way: a checklist's values in any order. */
export function sameFilter(
	a: ColumnFilter | undefined,
	b: ColumnFilter | undefined
): boolean {
	const plain = (f: ColumnFilter | undefined) =>
		stringify(f, undefined, (_, v: unknown) =>
			v instanceof Set ? [...(v as Set<string>)].sort() : v
		);
	return plain(a) === plain(b);
}

export function applyFilters(
	rows: Row[],
	filters: ReadonlyMap<string, ColumnFilter>,
	timeZone?: string
): Row[] {
	if (!filters.size) return rows;
	const list = [...filters];
	// Duplicates are counted over the rows coming in, before any filter narrows them.
	const dupes = new Map(
		list
			.filter(([, f]) => f.kind === 'duplicates')
			.map(([c]) => [c, duplicateKeys(rows, c)])
	);
	return rows.filter((r) =>
		list.every(([c, f]) => {
			const v = r.cells[c];
			if (f.kind === 'duplicates')
				return !isEmpty(v) && dupes.get(c)!.has(valueText(v));
			return matchesFilter(v, f, timeZone);
		})
	);
}

/**
 * Ticks or unticks values in a checklist filter. No filter means every value ticked, so the
 * first untick keeps all the others; ticking everything again removes the filter.
 */
export function toggleValues(
	current: ColumnFilter | undefined,
	all: ValueText[],
	keys: ValueText[],
	on: boolean
): ColumnFilter | undefined {
	const keep = new Set(current?.kind === 'values' ? current.keep : all);
	for (const k of keys) {
		if (on) keep.add(k);
		else keep.delete(k);
	}
	return keep.size === all.length ? undefined : { kind: 'values', keep };
}

/**
 * Applies "Select shown" after a search. With no filter every value is already ticked, so it means
 * what Excel's "Select all search results" does: keep only what the search found.
 * With a filter, the found values join it.
 */
export function selectShown(
	current: ColumnFilter | undefined,
	all: ValueText[],
	shown: ValueText[]
): ColumnFilter | undefined {
	if (current?.kind === 'values')
		return toggleValues(current, all, shown, true);
	return toggleValues({ kind: 'values', keep: new Set() }, all, shown, true);
}

/**
 * Returns what a values filter groups a cell by: its raw text, or for a list or object what its cell
 * shows ("3 items", "Cleo Müller"). No two lists of line items are alike, so their JSON would
 * make a checklist of one entry per row.
 */
export function valueKey(v: unknown): ValueText {
	return isPrimitive(v) ? valueText(v) : (summarize(v) as ValueText);
}

export interface ValueCount {
	/** Holds {@link valueKey}, the filter's key; `''` for empty cells. */
	key: ValueText;
	/** Holds a cell with this value, for formatting the checklist entry like the column. */
	sample: unknown;
	count: number;
}

const distinct = new WeakMap<Row[], Map<string, ValueText[]>>();

/** Lists every value key a column holds (see valueKey), counted once per rows array. */
export function columnValueKeys(rows: Row[], column: string): ValueText[] {
	let byColumn = distinct.get(rows);
	if (!byColumn) distinct.set(rows, (byColumn = new Map()));
	let keys = byColumn.get(column);
	if (!keys) {
		keys = [...new Set(rows.map((r) => valueKey(r.cells[column])))];
		byColumn.set(column, keys);
	}
	return keys;
}

/** Counts the distinct values of a column, most common first; empty cells as one entry. */
export function valueCounts(
	rows: Row[],
	column: string,
	locale?: string
): ValueCount[] {
	const counts = new Map<ValueText, ValueCount>();
	for (const r of rows) {
		const v = r.cells[column];
		const key = valueKey(v);
		const c = counts.get(key);
		if (c) c.count++;
		else
			counts.set(key, {
				key,
				sample: v,
				count: 1
			});
	}
	const compare = compareTextIn(locale);
	return [...counts.values()].sort(
		(a, b) => b.count - a.count || compare(a.key, b.key)
	);
}

/** Writes a range's bounds and what it leaves out: "≥ 100 · except 120 and 150". */
function withExcept(bounds: string | undefined, left: string[] = []): string {
	if (!left.length) return bounds ?? '';
	const except =
		left.length <= 2
			? t('filter.except', { names: listOf(left, 'conjunction') })
			: t('filter.exceptCount', { count: left.length });
	return bounds ? `${bounds} · ${except}` : except;
}

/**
 * Returns a range or dates filter that also leaves out `value` (a number, or a `yyyy-mm-dd` day). When
 * the bounds would then keep nothing (they held only that value), it leaves out just the value.
 */
export function leaveOut(
	current: ColumnFilter | undefined,
	value: number | string
): ColumnFilter {
	if (typeof value === 'number') {
		const f = current?.kind === 'range' ? current : { kind: 'range' as const };
		if (f.min === value && f.max === value)
			return { kind: 'range', except: [value] };
		return { ...f, except: [...new Set([...(f.except ?? []), value])] };
	}
	const f = current?.kind === 'dates' ? current : { kind: 'dates' as const };
	if (f.from === value && f.to === value)
		return { kind: 'dates', except: [value] };
	return { ...f, except: [...new Set([...(f.except ?? []), value])] };
}

/** Describes a filter in a few words, for the toolbar: "3 values", "≥ 100", "Mar 1 – Mar 31". */
export function describeFilter(
	f: ColumnFilter,
	formatNumber: (n: number) => string,
	formatDay: (day: string) => string,
	/** Formats a kept value as shown in the column; `''` is an empty cell. */
	formatKey: (key: ValueText) => string = (k) => k,
	/** Lists every value the column holds, to name what a filter leaves out when that's shorter. */
	all?: readonly ValueText[]
): string {
	switch (f.kind) {
		case 'values': {
			const names = (keys: Iterable<ValueText>, type: Intl.ListFormatType) =>
				listOf(
					[...keys].map((k) => (k ? formatKey(k) : t('common.empty'))),
					type
				);
			// One or two kept values read better named: "City: Prague or Brno".
			if (f.keep.size && f.keep.size <= 2) return names(f.keep, 'disjunction');
			// Nearly all kept: what's left out is what the filter says. "Customer: except Jan Müller".
			const left = all?.filter((k) => !f.keep.has(k)) ?? [];
			if (left.length && left.length < f.keep.size)
				return left.length <= 2
					? t('filter.except', { names: names(left, 'conjunction') })
					: t('filter.allBut', { count: left.length });
			return t('filter.valueCount', { count: f.keep.size });
		}
		case 'range': {
			let bounds: string | undefined;
			if (f.min !== undefined && f.max !== undefined)
				bounds =
					f.min === f.max
						? formatNumber(f.min)
						: `${formatNumber(f.min)} – ${formatNumber(f.max)}`;
			else if (f.min !== undefined) bounds = `≥ ${formatNumber(f.min)}`;
			else if (f.max !== undefined) bounds = `≤ ${formatNumber(f.max)}`;
			return withExcept(bounds, f.except?.map(formatNumber));
		}
		case 'dates': {
			let bounds: string | undefined;
			if (f.from && f.to)
				bounds =
					f.from === f.to
						? formatDay(f.from)
						: `${formatDay(f.from)} – ${formatDay(f.to)}`;
			else if (f.from) bounds = t('filter.fromDay', { day: formatDay(f.from) });
			else if (f.to) bounds = t('filter.untilDay', { day: formatDay(f.to) });
			return withExcept(bounds, f.except?.map(formatDay));
		}
		case 'match':
			if (f.terms.length > 2)
				return f.exact
					? t('filter.valueCount', { count: f.terms.length })
					: t('filter.termCount', { count: f.terms.length });
			if (f.exact) return listOf(f.terms, 'disjunction');
			return t('filter.contains', { term: listOf(f.terms, 'disjunction') });
		case 'duplicates':
			return t('filter.duplicates');
		case 'empty':
			return f.of
				? listOf(f.of.map(emptyKindName), 'disjunction')
				: t('filter.empty');
		case 'notEmpty':
			return t('filter.notEmpty');
	}
}

/** Names an empty kind as the filter does: "missing", "null", `""`. */
export function emptyKindName(k: EmptyKind): string {
	if (k === 'missing') return t('filter.missing');
	return k === 'null' ? 'null' : '""';
}
