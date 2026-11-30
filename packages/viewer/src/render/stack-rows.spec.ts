import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Stack } from '@arbitrary-ui/core/infer/bars';
import { stackRows } from './csv-item';

/** Builds a stack of the months' bars, a series per entry of `series`. */
function stackOf(series: Record<string, number[]>): Stack {
	const names = Object.keys(series);
	return {
		series: names.map((label) => ({ key: label, label })),
		bars: ['Jul', 'Aug'].map((label, i) => {
			const values = names.map((n) => series[n][i]);
			return { label, values, total: values.reduce((a, b) => a + b, 0) };
		}),
		other: false,
		clipped: false,
		notAmounts: false
	};
}

const group = t('chart.csvGroup');
const total = t('chart.csvTotal');

describe('stackRows', () => {
	it('gives a line per bar and a column per series, with no total for one series', () => {
		expect(stackRows(stackOf({ Orders: [100, 200] }))).toEqual([
			[group, 'Orders'],
			['Jul', 100],
			['Aug', 200]
		]);
	});

	it("adds the bars' totals for several series", () => {
		expect(stackRows(stackOf({ Web: [100, 200], Phone: [50, 100] }))).toEqual([
			[group, 'Web', 'Phone', total],
			['Jul', 100, 50, 150],
			['Aug', 200, 100, 300]
		]);
	});

	it('adds the totals only when asked, whatever the series', () => {
		const two = stackOf({ Web: [1, 2], Phone: [3, 4] });
		expect(stackRows(two, [], false)[0]).toEqual([group, 'Web', 'Phone']);
		expect(stackRows(stackOf({ Web: [1, 2] }), [], true)).toEqual([
			[group, 'Web', total],
			['Jul', 1, 1],
			['Aug', 2, 2]
		]);
	});

	it('puts a line drawn over the bars in a column after the series, before the total', () => {
		expect(
			stackRows(
				stackOf({ Web: [100, 200], Phone: [50, 100] }),
				[{ label: 'Target', values: [300] }],
				true
			)
		).toEqual([
			[group, 'Web', 'Phone', 'Target', total],
			['Jul', 100, 50, 300, 150],
			// A line shorter than the bars leaves its cell empty.
			['Aug', 200, 100, '', 300]
		]);
	});
});
