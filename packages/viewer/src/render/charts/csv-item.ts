// Takes a chart's values along as CSV, from its right-click menu.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Stack } from '@arbitrary-ui/core/infer/shapes/bars';
import { rowsToCsv, type Histogram } from '@arbitrary-ui/core/infer/table';
import { copyText } from '../clipboard';
import { downloadCsvFile } from '../download';
import { takeAlong, type MenuItem } from '../menu';

/**
 * Turns a bar or line chart's values into CSV: a line a group or period, a column a series, then a column a
 * line drawn over bars, and the series' total when `total`.
 */
export function stackRows(
	stack: Stack,
	lines: readonly { label: string; values: readonly number[] }[] = [],
	total = stack.series.length > 1
): (string | number)[][] {
	/** Leaves the field of a value that isn't there empty. */
	const field = (n: number) => (Number.isNaN(n) ? '' : n);
	return [
		[
			t('chart.csvGroup'),
			...stack.series.map((s) => s.label),
			...lines.map((l) => l.label),
			...(total ? [t('chart.csvTotal')] : [])
		],
		...stack.bars.map((b, i) => [
			b.label,
			...b.values.map(field),
			...lines.map((l) => l.values[i] ?? ''),
			...(total ? [field(b.total)] : [])
		])
	];
}

/** Holds what a CSV cell takes. */
export type CsvCell = string | number;

/** Turns the items into CSV: `header`, then a line an item that `lineOf` writes. */
export const headedRows = <T>(
	header: readonly CsvCell[],
	items: readonly T[],
	lineOf: (item: T, i: number) => readonly CsvCell[]
): CsvCell[][] => [
	[...header],
	...items.map((item, i) => [...lineOf(item, i)])
];

/**
 * Turns a pie's or treemap's parts into CSV: each one's name, amount and share of the whole, under
 * `nameHeader` for the name's column.
 */
export const shareRows = (
	nameHeader: string,
	parts: readonly { label: string; value: number }[],
	shareOf: (value: number) => string
): CsvCell[][] =>
	headedRows(
		[nameHeader, t('common.value'), t('chart.pieShare')],
		parts,
		(p) => [p.label, p.value, shareOf(p.value)]
	);

/** Turns a histogram into CSV: where each bin starts and ends, and how many values fall in it. */
export const binRows = (
	bins: Pick<Histogram, 'edges' | 'counts'>
): CsvCell[][] =>
	headedRows(
		[t('common.from'), t('common.to'), t('aggregate.count')],
		bins.counts,
		(n, i) => [bins.edges[i], bins.edges[i + 1], n]
	);

/**
 * Builds the line `CSV: Copy · Download` for what a chart shows: its header and rows, asked for when
 * clicked; `name` names the downloaded file.
 */
export function csvItem(
	name: string,
	rows: () => (string | number)[][]
): MenuItem {
	return takeAlong(
		'CSV',
		() => {
			copyText(rowsToCsv(rows()));
		},
		() => downloadCsvFile(`${name || 'chart'}.csv`, rowsToCsv(rows()))
	);
}
