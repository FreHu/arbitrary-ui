import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { binRows, headedRows, shareRows } from './charts/csv-item';

describe('binRows: a histogram as CSV', () => {
	it('writes where each bin starts and ends, and its count', () => {
		expect(binRows({ edges: [0, 10, 20, 30], counts: [4, 0, 7] })).toEqual([
			[t('chart.csvFrom'), t('chart.csvTo'), t('chart.csvCount')],
			[0, 10, 4],
			[10, 20, 0],
			[20, 30, 7]
		]);
	});
});

describe('headedRows: a chart’s items as CSV lines under a header', () => {
	it('writes the header, then a line an item', () => {
		expect(
			headedRows(['name', 'size'], ['a', 'bb'], (s) => [s, s.length])
		).toEqual([
			['name', 'size'],
			['a', 1],
			['bb', 2]
		]);
	});

	it('hands each line its item’s place', () => {
		expect(headedRows(['n'], ['x', 'y'], (_, i) => [i])).toEqual([
			['n'],
			[0],
			[1]
		]);
	});

	it('gives only the header for no items', () => {
		expect(headedRows(['n'], [], () => [1])).toEqual([['n']]);
	});
});

describe('shareRows: a pie’s or treemap’s parts as CSV', () => {
	it('writes each part’s name, amount and share under the given name header', () => {
		const rows = shareRows(
			'Group',
			[
				{ label: 'a', value: 3 },
				{ label: 'b', value: 1 }
			],
			(v) => `${v * 25}%`
		);
		expect(rows[0][0]).toBe('Group');
		expect(rows.slice(1)).toEqual([
			['a', 3, '75%'],
			['b', 1, '25%']
		]);
	});
});
