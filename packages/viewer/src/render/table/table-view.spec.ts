import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { describe, expect, it } from 'vitest';
import { totalTitle } from './table-view';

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

	it('counts the cells left out', () => {
		expect(
			totalTitle({ fn: 'avg', text: '', leftOut: 2 }, 'Average', count)
		).toBe(t('table.totalLeftOut', { count: 2, n: '#2' }));
	});

	it('says nothing of a plain total', () => {
		expect(totalTitle({ fn: 'sum', text: '60' }, 'Sum', count)).toBeUndefined();
	});
});
