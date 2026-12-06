import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { asLabel } from '@arbitrary-ui/core/infer/keys';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { mixedCurrencyRows } from '../currency-testing';
import { rowsOf, TEST_FORMAT } from './row-testing';
import { TableChartState, type ChartsHost } from './table-charts.svelte';

const amount = columnKey('amount');

/** Builds the host of a table showing `rows`, where `amount` is a measure. */
const hostOf = (rows: Row[], mixedMoney: boolean): ChartsHost => ({
	fieldOptions: () => undefined,
	input: () => rows,
	rows: () => rows,
	filtered: () => rows,
	columns: () => [amount],
	numberColumns: () => [amount],
	kindOf: () => 'measure',
	labelOf: () => asLabel('Amount'),
	optionsForColumn: () => undefined,
	format: () => TEST_FORMAT,
	mixedMoney: () => mixedMoney,
	setScatter: () => {}
});

const histOf = (rows: Row[], mixedMoney: boolean) => {
	const charts = new TableChartState(hostOf(rows, mixedMoney));
	charts.histColumn = amount;
	return charts.hist;
};

describe('TableChartState.hist', () => {
	it('draws one histogram per currency where the amounts are in several', () => {
		const hist = histOf(rowsOf(mixedCurrencyRows), true);
		expect(hist.map((h) => h.key)).toEqual(['CZK', 'EUR']);
		expect(hist.map((h) => h.title)).toEqual([
			t('table.distribution', {
				column: t('table.inCurrency', { measure: 'amount', currency: 'CZK' })
			}),
			t('table.distribution', {
				column: t('table.inCurrency', { measure: 'amount', currency: 'EUR' })
			})
		]);
		expect(hist[0].title).toContain('CZK');
	});

	it('draws one histogram, titled by the column, where the amounts share a currency', () => {
		const hist = histOf(
			rowsOf(
				mixedCurrencyRows.slice(0, 1).concat(mixedCurrencyRows.slice(2, 3))
			),
			false
		);
		expect(hist.map((h) => h.key)).toEqual(['']);
		expect(hist[0].title).toBe(t('table.distribution', { column: 'amount' }));
	});

	it('draws nothing until a column is chosen, or for a column with no numbers', () => {
		const charts = new TableChartState(hostOf(rowsOf(mixedCurrencyRows), true));
		expect(charts.hist).toEqual([]);
		expect(histOf(rowsOf([{ amount: 'n/a' }]), false)).toEqual([]);
	});
});
