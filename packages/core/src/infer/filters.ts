import { stringify } from './json';
import { listOf, t, uiLanguage } from '../i18n/language.svelte';
import { dateFormat, formatCount } from '../i18n/intl';
import { periodKey } from './shapes/buckets';
import {
	weekdayOfDay,
	weekHourReader,
	type WeekHourReader
} from './shapes/week-hours';
import { fold } from './fold';
import { isEmpty } from './guards';
import { isPrimitive, summarize, type Row } from './shape';
import {
	EMPTY_KINDS,
	type EmptyKind,
	type FieldOptions,
	type FilterOption,
	type FilterValue
} from './aui';
import {
	compareTextIn,
	numbersFirst,
	type NamesRead,
	valueText,
	scaledAmount,
	type ColumnKind,
	type ValueText,
	rowNumber
} from './table';
import { columnType } from './column-type';
import { perColumn } from './per-column';
import { shownTimes, type TimeReader } from './values/shown-time';
import { sourceAt } from './values/written-digits';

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
	 * `except`; with `weekday` (1 Monday to 7 Sunday) or `hour` (0–23), only the moments then
	 * (weekHourReader).
	 */
	| {
			kind: 'dates';
			from?: string;
			to?: string;
			except?: string[];
			weekday?: number;
			hour?: number;
	  }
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
	if (
		h.from !== undefined
		|| h.to !== undefined
		|| h.weekday !== undefined
		|| h.hour !== undefined
	)
		return {
			kind: 'dates',
			from: h.from,
			to: h.to,
			except: days,
			weekday: h.weekday,
			hour: h.hour
		};
	if (!h.except?.length) return undefined;
	if (kind === 'measure') return { kind: 'range', except: numbers };
	if (kind === 'date') return { kind: 'dates', except: days };
	const out = new Set(h.except.map(keyOf));
	return { kind: 'values', keep: new Set(all().filter((k) => !out.has(k))) };
}

/**
 * Writes a filter as an aui file does, what filterFromOption reads back. A checklist is written as
 * the values it keeps, or as `except` when that names fewer of the column's values (`all`). `reading` is how the
 * file's locale read the column (FieldOptions.reading).
 */
export function optionFromFilter(
	f: ColumnFilter,
	all: readonly ValueText[],
	reading?: FieldOptions['reading']
): FilterOption | undefined {
	const value = (k: ValueText): FilterValue => {
		if (k === '') return null;
		// A text would be taken as the file writes it: `1.234` as 1234.
		return reading && String(Number(k)) === k ? Number(k) : k;
	};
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

/**
 * Tells whether a filter keeps a cell. `timeOf` reads the column's dates as its cells show them: a
 * filter of days goes by those. `amountOf` reads its amounts, where they are stated as text, and `keyOf` keys its
 * values for a checklist (valueKey).
 */
export function matchesFilter(
	v: unknown,
	f: ColumnFilter,
	timeZone?: string,
	timeOf?: TimeReader,
	amountOf: (v: unknown) => number | undefined = scaledAmount,
	keyOf: (v: unknown) => ValueText = valueKey,
	weekHourOf: WeekHourReader = weekHourReader('', timeZone)
): boolean {
	switch (f.kind) {
		case 'values':
			// Nothing ticked is a step on the way ("clear all, then tick one"), not a wish to
			// see no rows: it filters nothing.
			return !f.keep.size || f.keep.has(keyOf(v));
		case 'range': {
			// A list of objects goes by how many it holds, as its cell reads.
			const n = amountOf(v);
			// Leaving values out, with no bounds, keeps the cells that hold no number.
			if (n === undefined) return f.min === undefined && f.max === undefined;
			return (
				(f.min === undefined || n >= f.min)
				&& (f.max === undefined || n <= f.max)
				&& !f.except?.includes(n)
			);
		}
		case 'dates': {
			if (f.weekday !== undefined || f.hour !== undefined) {
				const at = weekHourOf(v);
				const weekday = at?.weekday ?? weekdayOfDay(v);
				if (
					(f.weekday !== undefined && weekday !== f.weekday)
					|| (f.hour !== undefined && at?.hour !== f.hour)
				)
					return false;
			}
			const time = (timeOf ?? shownTimes('', { timeZone }))(v);
			if (time === undefined) return !f.from && !f.to;
			const day = periodKey(time, 'day');
			// A bound with a time (`2026-11-24T08:10`) is read on the clock, to its minute or second.
			const at =
				(f.from?.length ?? 0) > 10 || (f.to?.length ?? 0) > 10
					? new Date(time).toISOString()
					: day;
			return (
				(!f.from || at.slice(0, f.from.length) >= f.from)
				&& (!f.to || at.slice(0, f.to.length) <= f.to)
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

/** Gives what reads a column's numbers for a range: from its cell, or from the row where a field beside it states the unit. */
function rangeOf(
	rows: Row[],
	column: string,
	options: FieldOptions | undefined
) {
	const { reads } = columnType(rows, column, options);
	return {
		within: reads.amounts?.within,
		ofRow: reads.units && rowNumber(column, reads)
	};
}

/**
 * Keeps the rows every filter keeps. `optionsOf` gives a column's options, which can say how its dates
 * are written and which field names its objects.
 */
export function applyFilters<C extends string>(
	rows: Row[],
	filters: ReadonlyMap<C, ColumnFilter>,
	timeZone?: string,
	optionsOf?: (c: C) => FieldOptions | undefined,
	locale?: string
): Row[] {
	if (!filters.size) return rows;
	const list = [...filters].map(
		([c, f]) =>
			[
				c,
				f,
				f.kind === 'dates'
					? shownTimes(c, { timeZone }, optionsOf?.(c))
					: undefined,
				f.kind === 'range' ? rangeOf(rows, c, optionsOf?.(c)) : undefined,
				keyIn(optionsOf?.(c)?.title, locale),
				f.kind === 'dates'
					? weekHourReader(c, timeZone, optionsOf?.(c))
					: undefined
			] as const
	);
	// Duplicates are counted over the rows coming in, before any filter narrows them.
	const dupes = new Map(
		list
			.filter(([, f]) => f.kind === 'duplicates')
			.map(([c]) => [c, duplicateKeys(rows, c)])
	);
	return rows.filter((r) =>
		list.every(([c, f, timeOf, range, keyOf, weekHourOf]) => {
			const v = r.cells[c];
			if (f.kind === 'duplicates')
				return !isEmpty(v) && dupes.get(c)!.has(valueText(v));
			const ofRow = range?.ofRow;
			const amountOf = ofRow ? () => ofRow(r) : range?.within;
			if (matchesFilter(v, f, timeZone, timeOf, amountOf, keyOf, weekHourOf))
				return true;
			// Text is looked for as the file writes it too.
			const written = f.kind === 'match' && sourceAt(r.cells, c)?.text;
			return !!written && matchesFilter(written, f);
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
 * make a checklist of one entry per row. `title` is the column's option and `locale` the page's, as the cell
 * takes them.
 */
export function valueKey(
	v: unknown,
	title?: string,
	locale?: string
): ValueText {
	return isPrimitive(v)
		? valueText(v)
		: (summarize(v, title, locale) as ValueText);
}

/** Gives what keys the cells of one column (valueKey). */
const keyIn = (title?: string, locale?: string) => (v: unknown) =>
	valueKey(v, title, locale);

export interface ValueCount {
	/** Holds {@link valueKey}, the filter's key; `''` for empty cells. */
	key: ValueText;
	/** Holds a cell with this value, for formatting the checklist entry like the column. */
	sample: unknown;
	count: number;
}

/** Lists every value key a column holds (see valueKey), counted once per rows array. */
export const columnValueKeys = perColumn(
	(rows, column, title?: string, locale?: string): ValueText[] => [
		...new Set(rows.map((r) => valueKey(r.cells[column], title, locale)))
	]
);

/**
 * Counts the distinct values of a column, most common first, those of one count as the column sorts (`names`, its
 * reads'); empty cells as one entry.
 */
export function valueCounts(
	rows: Row[],
	column: string,
	title?: string,
	locale?: string,
	names?: NamesRead
): ValueCount[] {
	const counts = new Map<ValueText, ValueCount>();
	for (const r of rows) {
		const v = r.cells[column];
		const key = valueKey(v, title, locale);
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
	const shown = (v: ValueCount) => names?.of(v.sample) ?? v.key;
	const numberIn = (v: ValueCount) => names?.numberIn?.(v.sample);
	return [...counts.values()].sort(
		(a, b) =>
			b.count - a.count
			|| numbersFirst(numberIn(a), numberIn(b))
			|| compare(shown(a), shown(b))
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
	/** Writes a limit of a range as the column shows it: scaled, in its unit. Counts are not written with it. */
	formatLimit: (n: number) => string,
	formatDay: (day: string) => string,
	/** Formats a kept value as shown in the column; `''` is an empty cell. */
	formatKey: (key: ValueText) => string = (k) => k,
	/** Lists every value the column holds, to name what a filter leaves out when that's shorter. */
	all?: readonly ValueText[],
	/** Groups the digits of a count of values. */
	locale?: string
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
			return t('common.valueCount', {
				count: f.keep.size,
				n: formatCount(f.keep.size, locale)
			});
		}
		case 'range': {
			let bounds: string | undefined;
			if (f.min !== undefined && f.max !== undefined)
				bounds =
					f.min === f.max
						? formatLimit(f.min)
						: `${formatLimit(f.min)} – ${formatLimit(f.max)}`;
			else if (f.min !== undefined) bounds = `≥ ${formatLimit(f.min)}`;
			else if (f.max !== undefined) bounds = `≤ ${formatLimit(f.max)}`;
			return withExcept(bounds, f.except?.map(formatLimit));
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
			const when = weekHourName(f);
			if (when) bounds = bounds ? `${bounds} · ${when}` : when;
			return withExcept(bounds, f.except?.map(formatDay));
		}
		case 'match':
			if (f.terms.length > 2)
				return f.exact
					? t('common.valueCount', {
							count: f.terms.length,
							n: formatCount(f.terms.length, locale)
						})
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

/**
 * Names the weekday and hour a dates filter keeps, in the UI's language: "Mondays, 3:00–4:00",
 * "Mondays", "3:00–4:00"; undefined when it keeps any.
 */
export function weekHourName(f: {
	weekday?: number;
	hour?: number;
}): string | undefined {
	const day = f.weekday === undefined ? undefined : weekdayName(f.weekday);
	const hours = f.hour === undefined ? undefined : hourSpan(f.hour);
	if (day && hours) return t('filter.weekdayAtHours', { day, hours });
	if (day) return t('filter.onWeekday', { day });
	return hours;
}

/** Names an ISO weekday (1 Monday to 7 Sunday) in the UI's language: "Monday", or "Mon" short. */
export function weekdayName(
	weekday: number,
	width: 'long' | 'short' = 'long'
): string {
	// 2024-01-01 was a Monday.
	return dateFormat(uiLanguage(), { weekday: width, timeZone: 'UTC' }).format(
		Date.UTC(2024, 0, weekday)
	);
}

/** Writes the hours from `from` to `to` (the next one, unset) as the UI's language writes times: "3:00 – 4:00 AM". */
export function hourSpan(from: number, to = from + 1): string {
	return dateFormat(uiLanguage(), {
		hour: 'numeric',
		minute: '2-digit',
		timeZone: 'UTC'
	}).formatRange(Date.UTC(2024, 0, 1, from), Date.UTC(2024, 0, 1, to));
}

/** Names an empty kind as the filter does: "missing", "null", `""`. */
export function emptyKindName(k: EmptyKind): string {
	if (k === 'missing') return t('common.missing');
	return k === 'null' ? 'null' : '""';
}
