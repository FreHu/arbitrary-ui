import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { stackOf } from './stack-testing';
import { stackRows } from './csv-item';

const MONTHS = ['Jul', 'Aug'];
const group = t('chart.csvGroup');
const total = t('chart.csvTotal');

describe('stackRows', () => {
	it('gives a line per bar and a column per series, with no total for one series', () => {
		expect(stackRows(stackOf(MONTHS, { Orders: [100, 200] }))).toEqual([
			[group, 'Orders'],
			['Jul', 100],
			['Aug', 200]
		]);
	});

	it("adds the bars' totals for several series", () => {
		expect(
			stackRows(stackOf(MONTHS, { Web: [100, 200], Phone: [50, 100] }))
		).toEqual([
			[group, 'Web', 'Phone', total],
			['Jul', 100, 50, 150],
			['Aug', 200, 100, 300]
		]);
	});

	it('adds the totals only when asked, whatever the series', () => {
		const two = stackOf(MONTHS, { Web: [1, 2], Phone: [3, 4] });
		expect(stackRows(two, [], false)[0]).toEqual([group, 'Web', 'Phone']);
		expect(stackRows(stackOf(MONTHS, { Web: [1, 2] }), [], true)).toEqual([
			[group, 'Web', total],
			['Jul', 1, 1],
			['Aug', 2, 2]
		]);
	});

	it('puts a line drawn over the bars in a column after the series, before the total', () => {
		expect(
			stackRows(
				stackOf(MONTHS, { Web: [100, 200], Phone: [50, 100] }),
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
