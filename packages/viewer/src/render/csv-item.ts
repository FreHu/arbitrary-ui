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

/** A bar or line chart's values: a line a group or period, a column a series, and their total. */
export function stackRows(stack: Stack): (string | number)[][] {
	const several = stack.series.length > 1;
	return [
		[
			t('chart.csvGroup'),
			...stack.series.map((s) => s.label),
			...(several ? [t('chart.csvTotal')] : [])
		],
		...stack.bars.map((b) => [
			b.label,
			...b.values,
			...(several ? [b.total] : [])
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
