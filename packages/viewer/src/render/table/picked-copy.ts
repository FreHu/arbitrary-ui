// Decides what picking cells in a table takes (its rows and columns), what the picked block sums up
// to, and what a copy of it holds in each format.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import {
	numberFormatOf,
	toHtmlTable,
	toMarkdownTable,
	type ShownCell
} from '@arbitrary-ui/core/infer/copy-formats';
import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { own, setOwn } from '@arbitrary-ui/core/infer/record';
import type { Label } from '@arbitrary-ui/core/infer/keys';
import { moneyOf } from '@arbitrary-ui/core/infer/values/money';
import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
import {
	aggregate,
	type ColumnReads,
	commonFields,
	exportText,
	toCsv,
	toTsv,
	type Aggregate,
	type ColumnKind
} from '@arbitrary-ui/core/infer/table';
import type { FormatOptions, Formatted } from '@arbitrary-ui/core/infer/values';
import type { Copied } from '../clipboard';
import { numbered, type MenuItem } from '../menu';
import { totalText } from './table-figures';

/** Holds the columns a copy takes, in the table's order, with their headings as shown. */
export interface PickedColumns {
	columns: ColumnKey[];
	headers: Label[];
	/** Gives rows as data takes them: an amount a formula gave is whole, with its currency. */
	leaving: Leaving;
}

/** Describes what a copy needs of a table's columns (ColumnModel). */
export interface CopiedFrom {
	/** Lists the columns shown. */
	columns: ColumnKey[];
	/** Lists those a whole item has: the ones shown, and the ones the app hides by itself. */
	itemColumns: ColumnKey[];
	labelOf: (c: ColumnKey) => Label;
	leaving: Leaving;
}

/**
 * Gives rows as they leave the table: `text` for a format that writes a cell as text, `data` for one that holds
 * values (JSON).
 */
export type Leaving = (of: Row[], as?: 'text' | 'data') => Row[];

/**
 * Finds the figure that leaves in place of a cell's value, where the value alone would mislead: a group's sum in
 * several currencies, which holds them added up.
 */
export type FigureOf = (
	row: Row,
	c: ColumnKey
) => { text: string; value: unknown } | undefined;

/** Has rows leave with their figures (FigureOf) in place of the cells' values. */
export const leavingWith =
	(
		leaving: (of: Row[]) => Row[],
		columns: () => readonly ColumnKey[],
		figureOf: FigureOf | undefined
	): Leaving =>
	(of, as = 'text') => {
		const out = leaving(of);
		if (!figureOf) return out;
		return of.map((r, i) => {
			const cells = { ...out[i].cells };
			for (const c of columns()) {
				const figure = figureOf(r, c);
				if (figure)
					setOwn(cells, c, as === 'text' ? figure.text : figure.value);
			}
			return { ...out[i], cells };
		});
	};

/** Lists the columns copying takes while picking: the picked ones as shown, else every one of an item. */
export function pickedColumns(
	picked: ReadonlySet<ColumnKey>,
	{ columns, itemColumns, labelOf, leaving }: CopiedFrom
): PickedColumns {
	const taken = picked.size
		? columns.filter((c) => picked.has(c))
		: itemColumns;
	return { columns: taken, headers: taken.map(labelOf), leaving };
}

/** Lists the rows copying takes while picking: the picked ones, else, with columns picked, every match. */
export function pickedRows(
	picked: Row[],
	columnsPicked: boolean,
	matching: Row[]
): Row[] {
	return picked.length || !columnsPicked ? picked : matching;
}

/** Lists the rows a copy takes: the picked ones, else the keyboard's row. */
export function copyRows(picked: Row[], active: Row | undefined): Row[] {
	if (picked.length) return picked;
	return active ? [active] : [];
}

/**
 * Sums up the picked cells, as a spreadsheet's status bar does: how many hold a value, and, when the
 * block holds one column of amounts, their sum, average, lowest and highest, written as that column
 * writes its totals. Amounts of several columns don't add up to anything, so they get the count
 * alone, and so do groups' figures in several currencies.
 */
export function pickFigures(
	rows: Row[],
	columns: ColumnKey[],
	o: {
		kindOf: (c: ColumnKey) => ColumnKind;
		optionsOf: (c: ColumnKey) => FieldOptions | undefined;
		readsOf: (c: ColumnKey) => ColumnReads;
		label: (fn: Aggregate, c: ColumnKey) => string;
		format: FormatOptions;
		figureOf?: FigureOf;
	}
): {
	cells: number;
	figures: { label: string; text: string }[];
	/** Says a figure is written once per currency, or per unit. */
	per?: 'currency' | 'unit';
} {
	let cells = 0;
	for (const r of rows)
		for (const c of columns) if (!isEmpty(r.cells[c])) cells++;
	const measures = columns.filter((c) => o.kindOf(c) === 'measure');
	if (measures.length !== 1 || !cells) return { cells, figures: [] };
	const [c] = measures;
	if (o.figureOf && rows.some((r) => o.figureOf?.(r, c)))
		return { cells, figures: [] };
	const shared = commonFields(rows);
	const reads = o.readsOf(c);
	let per: 'currency' | 'unit' | undefined;
	const figures = (['sum', 'avg', 'min', 'max'] as const).flatMap((fn) => {
		const v = aggregate(rows, c, fn, reads);
		if (v === undefined) return [];
		const total = totalText(
			c,
			fn,
			v,
			rows,
			reads,
			shared,
			o.format,
			o.optionsOf(c)
		);
		per ??= total.per;
		return [{ label: o.label(fn, c), text: total.text }];
	});
	return { cells, figures, per };
}

/**
 * Gives the value a spreadsheet should hold for a cell rather than its text: its moment, true or
 * false, or its number (an amount of money's amount). Digits written as text (a ZIP code, an id
 * with leading zeros) stay text.
 */
export function spreadsheetValueOf(
	v: unknown,
	f: Formatted
): ShownCell['value'] {
	if (f.moment) return f.moment;
	if (typeof f.yes === 'boolean') return f.yes;
	if (typeof v === 'number') return v;
	return f.amount ?? moneyOf(v)?.amount;
}

/** Lists the rows' cells in the columns as they show, for an HTML or Markdown table. */
export function shownCells(
	of: Row[],
	columns: ColumnKey[],
	o: {
		numeric: (c: ColumnKey) => boolean;
		formatted: (c: ColumnKey, v: unknown, cells: Row['cells']) => Formatted;
		locale: string | undefined;
		leaving: Leaving;
		figureOf?: FigureOf;
	}
): ShownCell[][] {
	const numeric = columns.map(o.numeric);
	const data = o.leaving(of);
	return of.map((r, at) =>
		columns.map((c, i) => {
			const v = r.cells[c];
			if (isEmpty(v)) return { text: '', numeric: numeric[i] };
			const figure = o.figureOf?.(r, c);
			if (figure) return { text: figure.text, numeric: numeric[i] };
			const f = o.formatted(c, v, r.cells);
			const value = spreadsheetValueOf(data[at].cells[c], f);
			return {
				text: f.text,
				numeric: numeric[i],
				value,
				// A number shows in the spreadsheet as it shows here: decimals, currency.
				format:
					typeof value === 'number'
						? numberFormatOf(f.text, value, o.locale)
						: undefined
			};
		})
	);
}

/**
 * Gives what a plain copy of `of` holds: an HTML table of the cells as they show, for apps that
 * paste tables, and TSV of the values as written, which spreadsheets and plain text take.
 */
export function copied(
	of: Row[],
	picked: PickedColumns,
	shown: (of: Row[], columns: ColumnKey[]) => ShownCell[][]
): Copied {
	return {
		text: toTsv(picked.columns, picked.headers, picked.leaving(of)),
		html: toHtmlTable(picked.headers, shown(of, picked.columns))
	};
}

/** Lists the rows' cells in the columns as written, for a Markdown table of the values themselves. */
const writtenCells = (
	of: Row[],
	columns: readonly ColumnKey[]
): ShownCell[][] =>
	of.map((r) =>
		columns.map((c) => {
			const v = r.cells[c];
			return {
				text: v === null || v === undefined ? '' : exportText(v),
				numeric: typeof v === 'number' || typeof v === 'bigint'
			};
		})
	);

/**
 * Lists the Copy as… menu: the formats to copy the rows `of` in, each as plain text. `whole`: the
 * rows are the whole table's, which Ctrl+C doesn't copy.
 */
export function copyAsItems(
	of: Row[],
	picked: PickedColumns,
	o: {
		whole?: boolean;
		shown: (of: Row[], columns: ColumnKey[]) => ShownCell[][];
		copyTable: (copy: Copied) => void;
		copyText: (text: string) => void;
	}
): MenuItem[] {
	const { columns, headers } = picked;
	/** Gives the rows as text takes them. */
	const written = () => picked.leaving(of);
	const copy = (text: () => string) => () => o.copyText(text());
	return numbered([
		{ heading: t('table.copyAs') },
		{
			label: t('common.table'),
			shortcut: o.whole ? undefined : 'Ctrl+C',
			onclick: () => o.copyTable(copied(of, picked, o.shown))
		},
		{ separator: true },
		{ label: 'CSV', onclick: copy(() => toCsv(columns, headers, written())) },
		{ label: 'TSV', onclick: copy(() => toTsv(columns, headers, written())) },
		{
			label: 'Markdown',
			onclick: copy(() => toMarkdownTable(headers, o.shown(of, columns)))
		},
		{
			label: t('table.copyMarkdownAsWritten'),
			onclick: copy(() =>
				toMarkdownTable(headers, writtenCells(written(), columns))
			)
		},
		{
			label: 'JSON',
			onclick: copy(() =>
				stringify(
					picked
						.leaving(of, 'data')
						.map((r) =>
							Object.fromEntries(
								columns.map((c) => [c, own(r.cells, c) ?? null])
							)
						),
					2
				)
			)
		},
		{
			label: 'HTML',
			onclick: copy(() => toHtmlTable(headers, o.shown(of, columns)))
		}
	]);
}
