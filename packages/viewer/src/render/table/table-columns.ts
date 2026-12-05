/*
 * Builds a table's columns step by step: the data's columns, pulled-up fields after
 * their root column, converted money after its source, then what the options and the reader show.
 * Plain functions over plain values; TableView keeps one derived value per step, so each step
 * reruns only when what it reads changes.
 */
import { listOf, t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { keyLabel } from '@arbitrary-ui/core/infer/keys';
import {
	betweenKey,
	leafPaths,
	listPaths,
	sinceKey
} from '@arbitrary-ui/core/infer/added-columns';
import {
	columnKey,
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
	type DateFormat,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import { columnKind, type ColumnKind } from '@arbitrary-ui/core/infer/table';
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
 * Lists the fields a column can lend the table as columns of their own: an object's fields, a list's
 * items' fields joined or summed and their count, and for a date column the time since the
 * previous row's and until each other date column's. Returns none for a column the data doesn't have.
 */
export function addablePaths(
	rows: Row[],
	columns: ColumnKey[],
	column: ColumnKey,
	isDate: (c: ColumnKey) => boolean
): ColumnKey[] {
	if (!columns.includes(column)) return [];
	return [
		...leafPaths(rows, column),
		...listPaths(rows, column),
		...(isDate(column)
			? [
					sinceKey(column),
					...columns
						.filter((o) => o !== column && isDate(o))
						.map((o) => betweenKey(column, o))
				]
			: [])
	];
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
	dateStyle: (c: string) => DateFormat | undefined;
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
			label: t('table.note'),
			detail: true,
			...base
		};
	// Only translation columns are languages; elsewhere the column name is a name.
	if (o.pivot === 'missing')
		return { label: languageLabel(c, o.format.locale), ...base };
	if (o.pivot) return { label: c, ...base };
	// A column that would mix chips and text reads as text throughout.
	const fromOptions =
		!base?.format && o.mixedChips.has(c)
			? { ...base, format: 'text' as const }
			: base;
	const style = o.dateStyle(c);
	return style ? { ...fromOptions, dateFormat: style } : fromOptions;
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
 * Puts columns in the order the reader dragged them into: those `order` names first, in its order,
 * then any it doesn't name (a column the data or the reader brought since) in their own order. Names
 * `order` has that the table no longer has are skipped. Without an order, the columns stay as given.
 */
export function inReaderOrder(
	columns: readonly ColumnKey[],
	order: readonly string[] | undefined
): ColumnKey[] {
	if (!order) return [...columns];
	const present = new Set<string>(columns);
	const named = order.filter((c) => present.has(c)).map(columnKey);
	const placed = new Set<string>(named);
	return [...new Set([...named, ...columns.filter((c) => !placed.has(c))])];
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
	return columns.filter(
		(c) =>
			isComparedColumn(c)
			&& rows.filter((r) => !isEmpty(r.cells[c])).length < limit
	);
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
