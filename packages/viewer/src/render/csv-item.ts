// A chart's values taken along as CSV, from its right-click menu.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Stack } from '@arbitrary-ui/core/infer/bars';
import { csvField } from '@arbitrary-ui/core/infer/csv-field';
import { copyText } from './clipboard';
import { downloadFile } from './download';
import { takeAlong, type MenuItem } from './menu';

/** Rows as RFC 4180 CSV: a header row, then one line a row, numbers as they are. */
export const toCsvText = (rows: readonly (readonly (string | number)[])[]) =>
	rows.map((row) => row.map((c) => csvField(String(c))).join(',')).join('\r\n');

/**
 * A bar or line chart's values: a line a group or period, a column a series, then a column a
 * line drawn over bars, and the series' total when `total`.
 */
export function stackRows(
	stack: Stack,
	lines: readonly { label: string; values: readonly number[] }[] = [],
	total = stack.series.length > 1
): (string | number)[][] {
	return [
		[
			t('chart.csvGroup'),
			...stack.series.map((s) => s.label),
			...lines.map((l) => l.label),
			...(total ? [t('chart.csvTotal')] : [])
		],
		...stack.bars.map((b, i) => [
			b.label,
			...b.values,
			...lines.map((l) => l.values[i] ?? ''),
			...(total ? [b.total] : [])
		])
	];
}

/**
 * The line `CSV: Copy · Download` for what a chart shows: its header and rows, asked for when
 * clicked; `name` names the downloaded file.
 */
export function csvItem(
	name: string,
	rows: () => (string | number)[][]
): MenuItem {
	return takeAlong(
		'CSV',
		() => {
			copyText(toCsvText(rows()));
		},
		() => downloadFile(`${name || 'chart'}.csv`, toCsvText(rows()), 'text/csv')
	);
}
