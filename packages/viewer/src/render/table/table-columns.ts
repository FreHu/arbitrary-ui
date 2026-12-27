/*
 * Builds a table's columns step by step: the data's columns, pulled-up fields after
 * their root column, converted money after its source, then what the options and the reader show.
 * Plain functions over plain values; TableView keeps one derived value per step, so each step
 * reruns only when what it reads changes.
 */
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { keyLabel } from '@arbitrary-ui/core/infer/keys';
import { leafPaths, listPaths } from '@arbitrary-ui/core/infer/added-columns';
import {
	isComparedColumn,
	KEY_COLUMN,
	NOTE_COLUMN,
	REST,
	type ColumnKey,
	type PivotKind,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import type { Conversion } from '@arbitrary-ui/core/infer/values/convert';
import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import {
	formatValue,
	languageLabel,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import {
	columnKind,
	columnReads,
	settledOptions,
	type ColumnKind,
	type ColumnReads
} from '@arbitrary-ui/core/infer/table';
import { textsOf } from '@arbitrary-ui/core/infer/shown-amounts';
import { odataColumns } from '@arbitrary-ui/core/infer/formats/odata';

/** Sets how many of the first rows a column's look is judged by. */
export const SAMPLE_ROWS = 200;

/** Finds the first sampled row where the column has a value. */
export const firstFilled = (rows: Row[], c: ColumnKey): Row | undefined =>
	rows.slice(0, SAMPLE_ROWS).find((r) => !isEmpty(r.cells[c]));

/** Works out what a column's totals can be (see aggregatesFor), from its first filled value. */
export function kindFromFirst(
	rows: Row[],
	c: ColumnKey,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): ColumnKind {
	const r = firstFilled(rows, c);
	return columnKind(
		r && formatValue(c, r.cells[c], r.cells, format, fieldOptions).kind
	);
}

/**
 * Works out what a column's totals can be, and what reads its cells for them: a column whose texts are amounts
 * is told by all of its cells, and so is one of dates beside them; any other by its first filled one.
 */
export function kindAndReads(
	rows: Row[],
	c: ColumnKey,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): { kind: ColumnKind; reads: ColumnReads } {
	const first = kindFromFirst(rows, c, format, fieldOptions);
	if (fieldOptions?.format)
		return {
			kind: first,
			reads: columnReads(rows, c, fieldOptions, first === 'date')
		};
	const { counts } = textsOf(rows, c, fieldOptions);
	// Numbers under a name such as `createdAt` are moments.
	const number =
		counts.dates && counts.numbers
			? rows.find((r) => typeof r.cells[c] === 'number')
			: undefined;
	const moments =
		number
		&& formatValue(c, number.cells[c], number.cells, format, fieldOptions).kind
			=== 'date'
			? counts.numbers
			: 0;
	const { numbers, objects, digits, grouped, percent, span } = counts;
	const others =
		numbers - moments + objects + digits + grouped + percent + span;
	const dates = counts.dates
		? counts.dates + moments > others
		: first === 'date';
	const reads = columnReads(rows, c, fieldOptions, dates);
	if (dates) return { kind: 'date', reads };
	if (reads.amounts?.amounts) return { kind: 'measure', reads };
	return { kind: first === 'date' ? 'other' : first, reads };
}

/** Tells whether a column's first values format as dates. */
export function isDateColumn(
	rows: Row[],
	c: ColumnKey,
	format: FormatOptions,
	fieldOptions: FieldOptions | undefined
): boolean {
	let seen = 0;
	for (const r of rows) {
		const v = r.cells[c];
		if (isEmpty(v)) continue;
		if (formatValue(c, v, r.cells, format, fieldOptions).kind !== 'date')
			return false;
		if (++seen >= 5) break;
	}
	return seen > 0;
}

/**
 * Lists the fields a column can lend the table as columns of their own: an object's fields, and a
 * list's items' fields joined. What a formula works out from it is ColumnModel's #formulaOffers.
 * Returns none for a column the data doesn't have.
 */
export function addablePaths(
	rows: Row[],
	columns: ColumnKey[],
	column: ColumnKey
): ColumnKey[] {
	if (!columns.includes(column)) return [];
	return [...leafPaths(rows, column), ...listPaths(rows, column)];
}

/**
 * Finds the columns whose values would come out partly as chips, partly as text: a `status` with an
 * occasional long message. One look per column, so they show as text throughout.
 */
export function mixedChipColumns(
	sample: Row[],
	columns: ColumnKey[],
	optionsOf: (c: ColumnKey) => FieldOptions | undefined,
	format: FormatOptions
): Set<string> {
	const out = new Set<string>();
	for (const c of columns) {
		let chip = false;
		let text = false;
		for (const r of sample) {
			const v = r.cells[c];
			if (typeof v !== 'string' || v === '') continue;
			const kind = formatValue(c, v, r.cells, format, optionsOf(c)).kind;
			if (kind === 'chip') chip = true;
			else if (kind === 'text' || kind === 'multiline') text = true;
			if (chip && text) {
				out.add(c);
				break;
			}
		}
	}
	return out;
}

/** Describes what a column's option becomes once the table's own knowledge is layered on. */
export interface OptionsContext {
	pivot: PivotKind | false | undefined;
	format: FormatOptions;
	/** Gives options by path, before the table's own additions. */
	base: (c: string) => FieldOptions | undefined;
	/** Works as `base`, for a column the options name directly (a converted column's own option). */
	resolve: (c: ColumnKey) => FieldOptions | undefined;
	mixedChips: ReadonlySet<string>;
	/** Maps a converted column to its source. */
	convertedFrom: ReadonlyMap<string, string>;
	conversions: ReadonlyMap<string, Conversion>;
}

export function optionsForColumn(
	c: ColumnKey,
	o: OptionsContext
): FieldOptions | undefined {
	const src = o.convertedFrom.get(c);
	if (src) return convertedOptions(c, src, o);
	const base = o.base(c);
	if (o.pivot && c === KEY_COLUMN)
		return {
			format: 'plain',
			label: t('table.key'),
			...base
		};
	// Read under each row, so the languages compared keep the width.
	if (c === NOTE_COLUMN)
		return {
			format: 'text',
			label: t('notes.note'),
			detail: true,
			...base
		};
	// Only translation columns are languages; elsewhere the column name is a name.
	// Its texts are messages: a bare `{name}` in one is a placeholder.
	if (o.pivot === 'missing')
		return {
			label: languageLabel(c, o.format.locale),
			language: 'icu',
			...base
		};
	if (o.pivot) return { label: c, ...base };
	// A column that would mix chips and text reads as text throughout.
	return !base?.format && o.mixedChips.has(c)
		? { ...base, format: 'text' as const }
		: base;
}

/**
 * Gives a computed column's own options, under what the options set for the column: its name as
 * written for a heading, as someone typed it ("Lines of several", never title-cased as a key), a
 * duration (a span of two dates) read as one, from milliseconds, and what its formula keeps from the
 * columns it reads (`kept`, keptOptions).
 */
export const computedColumnOptions = (
	name: string,
	kind: string | undefined,
	fieldOptions: FieldOptions | undefined,
	kept?: FieldOptions
): FieldOptions => ({
	label: name,
	...(kind === 'duration' && { format: 'duration', sourceUnit: 'ms' }),
	...kept,
	...fieldOptions
});

/**
 * Works out the options each of `columns` shows with: its own (optionsForColumn), with the scale of a
 * percent column and the reading of a column of clocks settled by the values in `sample`, the first of `rows`.
 */
export function shownColumnOptions(
	columns: readonly ColumnKey[],
	sample: Row[],
	rows: Row[],
	o: OptionsContext
): Map<string, FieldOptions | undefined> {
	return new Map(
		columns.map((c) => [
			c as string,
			settledOptions(sample, c, o.format, optionsForColumn(c, o), rows)
		])
	);
}

/** A converted column reads as money in the target currency, named after its source. */
function convertedOptions(
	c: ColumnKey,
	src: string,
	o: OptionsContext
): FieldOptions {
	const to = o.conversions.get(src)?.to?.toUpperCase();
	const srcOptions = o.base(src);
	const own = o.resolve(c);
	const column = keyLabel(src, o.format, srcOptions?.label);
	return {
		...own,
		label: to
			? t('table.convertedColumn', { column, currency: to })
			: t('table.convertedColumnNoCurrency', { column }),
		format: 'money',
		currency: to,
		decimals: srcOptions?.decimals,
		// A total belongs on the converted column; on the mixed source it means nothing.
		aggregate: own?.aggregate ?? srcOptions?.aggregate
	};
}

/**
 * Lists the columns a `columns` option allows, in its order, or all of them. The key column comes
 * first, and a converted column after its source even when the option lists only the source. `REST`
 * in the option stands for the columns it doesn't name, in `all`'s order; a worked-out column
 * (`workedOut`) named after it stays there, beside its source, where a plain one comes last. Only the
 * first `REST` counts; a later one is ignored, and so is a column named again.
 */
export function orderFromOptions(
	all: ColumnKey[],
	fromOptions: ColumnKey[] | undefined,
	converted: ReadonlyMap<string, ColumnKey>,
	workedOut: ReadonlySet<ColumnKey> = new Set()
): ColumnKey[] {
	if (!fromOptions) return all;
	const named = (cs: ColumnKey[]) =>
		cs.filter((c) => c !== KEY_COLUMN && c !== REST && all.includes(c));
	const withConverted = (cs: ColumnKey[]) =>
		cs.flatMap((c) => {
			const key = converted.get(c);
			return key && !fromOptions.includes(key) ? [c, key] : [c];
		});
	const keyColumn = all.filter((c) => c === KEY_COLUMN);
	const rest = fromOptions.indexOf(REST);
	if (rest < 0)
		return [...new Set([...keyColumn, ...withConverted(named(fromOptions))])];
	const lead = withConverted(named(fromOptions.slice(0, rest)));
	const tail = withConverted(
		named(fromOptions.slice(rest + 1)).filter(
			(c) => !lead.includes(c) && !workedOut.has(c)
		)
	);
	const taken = new Set([...lead, ...tail]);
	// A column named twice shows once, where first named: the table keys its columns by name.
	return [
		...new Set([
			...keyColumn,
			...lead,
			...all.filter((c) => c !== KEY_COLUMN && !taken.has(c)),
			...tail
		])
	];
}

export type PinSide = 'start' | 'end';

/**
 * Columns pinned left lead and those pinned right trail, each in their own order, so they can
 * stick to their edge together.
 */
export function pinnedToEdges(
	columns: ColumnKey[],
	sideOf: (c: ColumnKey) => PinSide | undefined
): ColumnKey[] {
	return [
		...columns.filter((c) => sideOf(c) === 'start'),
		...columns.filter((c) => !sideOf(c)),
		...columns.filter((c) => sideOf(c) === 'end')
	];
}

/** Past this many, the columns button's tooltip names the first ones and counts the rest. */
const NAMED_HIDDEN = 10;

/**
 * Writes the columns button's tooltip: the hidden columns by their headings, so a rare one the reader
 * came for can be found without opening the menu. Returns none while every column shows.
 */
export function hiddenColumnsTitle(
	labels: string[],
	fmtCount: (n: number) => string
): string | undefined {
	if (!labels.length) return undefined;
	const rest = labels.length - NAMED_HIDDEN;
	const named =
		rest > 1
			? [
					...labels.slice(0, NAMED_HIDDEN),
					t('table.chooseColumnsMore', { n: fmtCount(rest), count: rest })
				]
			: labels;
	return t('table.chooseColumnsHidden', {
		columns: listOf(named, 'conjunction')
	});
}

/** Below this many rows, a column is rare by chance, not by nature. */
const RARE_MIN_ROWS = 50;
/** Counts a column as rare when it is filled in fewer than this share of the rows. */
const RARE_SHARE = 0.05;

/**
 * Finds the columns only a few rows fill, as `cpu` or `bin` in a package lock, and in a table of two
 * rows or more those no row fills (a gallery's Camera, for screenshots): hidden to start with, so the
 * columns most rows have fit; the column menu still lists them.
 */
export function rareColumns(rows: Row[], columns: ColumnKey[]): ColumnKey[] {
	if (rows.length < 2) return [];
	const limit = rows.length < RARE_MIN_ROWS ? 1 : rows.length * RARE_SHARE;
	const compared = columns.filter(isComparedColumn);
	const rare = compared.filter(
		(c) => rows.filter((r) => !isEmpty(r.cells[c])).length < limit
	);
	// Rare beside the others only: where every column would go (a table not filled in yet), none does.
	return rare.length === compared.length ? [] : rare;
}

/**
 * Finds the columns hidden before anyone picks: the rare ones (rareColumns) and OData's own fields
 * (odataColumns), from the first rows. A log keeps its rare fields: one is often what it was opened
 * for, `err` on the lines that failed.
 */
export function hiddenAtStart(
	rows: Row[],
	columns: ColumnKey[],
	log: boolean
): Set<ColumnKey> {
	return new Set([
		...(log ? [] : rareColumns(rows, columns)),
		...odataColumns(rows, columns)
	]);
}
