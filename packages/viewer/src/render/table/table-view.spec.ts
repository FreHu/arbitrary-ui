import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { describe, expect, it } from 'vitest';
import { totalTitle } from './table-view';
import type { ValueText } from '@arbitrary-ui/core/infer/table';

describe('totalTitle', () => {
	const count = (n: number) => `#${n}`;

	it('says how many values a percentile needs and how many there are', () => {
		expect(
			totalTitle(
				{ fn: 'p99', text: '—', needs: { needed: 100, count: 1 } },
				'p99',
				count
			)
		).toBe(
			t('table.totalNeedsValues', {
				figure: 'p99',
				needed: '#100',
				n: '#1',
				count: 1
			})
		);
	});

	it('says a total in several currencies is one per currency', () => {
		expect(
			totalTitle({ fn: 'sum', text: '', perCurrency: true }, 'Sum', count)
		).toBe(t('table.mixedCurrenciesTotal'));
	});

	const leftOut = (values: string[], n: number, more: number) =>
		totalTitle(
			{
				fn: 'avg',
				text: '',
				leftOut: { count: n, values: values as ValueText[], more }
			},
			'Average',
			count
		);

	it('counts the cells left out and names what they hold', () => {
		expect(leftOut(['n/a'], 1, 0)).toBe(
			"#1 value isn't a number and is left out: “n/a”."
		);
		expect(leftOut(['n/a', 'TBD'], 3, 0)).toBe(
			"#3 values aren't numbers and are left out: “n/a” and “TBD”."
		);
	});

	it('names the first few values left out and counts the others', () => {
		expect(leftOut(['n/a', 'TBD', '-'], 9, 1)).toBe(
			"#9 values aren't numbers and are left out: “n/a”, “TBD”, “-” and #1 other."
		);
		expect(leftOut(['n/a', 'TBD', '-'], 9, 4)).toBe(
			"#9 values aren't numbers and are left out: “n/a”, “TBD”, “-” and #4 others."
		);
	});

	it('says nothing of a plain total', () => {
		expect(totalTitle({ fn: 'sum', text: '60' }, 'Sum', count)).toBeUndefined();
	});
});
