import { describe, expect, it } from 'vitest';
import {
	addConvertedColumns,
	baseCurrency,
	convertValue,
	detectRateField
} from './convert';
import { aggregate, commonFields, GROUP_ROWS, groupRows } from '../table';
import { formatValue } from '../values';

const rows = [
	{
		key: 0,
		cells: {
			amount: 100,
			currency: 'CZK',
			exchangeRate: 0.04
		}
	},
	{
		key: 1,
		cells: {
			amount: 10,
			currency: 'USD',
			exchangeRate: 0.9
		}
	},
	{
		key: 2,
		cells: {
			amount: 5,
			currency: 'EUR',
			exchangeRate: 1
		}
	},
	{ key: 3, cells: { amount: 7, currency: 'GBP' } }
];

describe('convertValue', () => {
	it('multiplies by a per-row rate, or divides', () => {
		expect(
			convertValue(100, rows[0].cells, { to: 'EUR', rate: 'exchangeRate' })
		).toBeCloseTo(4);
		expect(
			convertValue(
				100,
				{ currency: 'CZK', czkPerEur: 25 },
				{
					to: 'EUR',
					rate: 'czkPerEur',
					divide: true
				}
			)
		).toBe(4);
	});
	it('uses a fixed table by row currency; the target currency needs no rate', () => {
		const c = { to: 'EUR', rates: { CZK: 0.04, USD: 0.9 } };
		expect(convertValue(100, rows[0].cells, c)).toBeCloseTo(4);
		expect(convertValue(5, rows[2].cells, c)).toBe(5);
		expect(convertValue(7, rows[3].cells, c)).toBeUndefined();
	});
	it('rounds to the target currency minor units, dropping float noise', () => {
		const cells = { currency: 'USD', exchangeRate: 0.9213 };
		expect(
			convertValue(1595.92, cells, { to: 'EUR', rate: 'exchangeRate' })
		).toBe(1470.32);
		expect(
			convertValue(
				2139.46,
				{ currency: 'CZK', r: 0.0398 },
				{ to: 'EUR', rate: 'r' }
			)
		).toBe(85.15);
		expect(
			convertValue(
				100,
				{ currency: 'EUR', r: 162.37 },
				{ to: 'JPY', rate: 'r' }
			)
		).toBe(16237);
		expect(convertValue(1, { r: 1 / 3 }, { rate: 'r' })).toBe(0.3333);
		// An amount written in thousands converts as the full one it shows.
		expect(
			convertValue(1.5, { r: 0.5 }, { rate: 'r' }, { multiplier: 1000 })
		).toBe(750);
	});
	it('missing rate, zero divisor, non-numbers', () => {
		expect(
			convertValue(7, rows[3].cells, { to: 'EUR', rate: 'exchangeRate' })
		).toBeUndefined();
		expect(
			convertValue(1, { r: 0 }, { rate: 'r', divide: true })
		).toBeUndefined();
		expect(
			convertValue('x', rows[0].cells, { rate: 'exchangeRate' })
		).toBeUndefined();
	});
});

describe('applyConversions', () => {
	const conv = new Map([['amount', { to: 'EUR', rate: 'exchangeRate' }]]);
	const out = addConvertedColumns(rows, conv, () => undefined);
	it('adds a converted column beside the untouched source', () => {
		expect(out.columns.get('amount')).toBe('amount_EUR');
		expect(out.rows[0].cells.amount_EUR).toBeCloseTo(4);
		expect(out.rows[0].cells.amount).toBe(100);
		expect(out.rows[0].cells.currency).toBe('CZK');
		expect(out.rows[3].cells.amount_EUR).toBeNull();
		expect(rows[0].cells).not.toHaveProperty('amount_EUR');
	});
	it('totals the converted column in one currency', () => {
		const sum = aggregate(out.rows, 'amount_EUR', 'sum', {}) as number;
		expect(sum).toBeCloseTo(4 + 9 + 5);
		expect(
			formatValue('amount_EUR', sum, commonFields(out.rows), {
				locale: 'en-US'
			}).text
		).toBe('€18.00');
	});
	it('reuses a converted column the rows already carry', () => {
		const again = addConvertedColumns(out.rows, conv, () => undefined);
		expect(again.rows).toBe(out.rows);
	});
	it('groups by currency and sums the converted column', () => {
		const g = groupRows(
			out.rows,
			'currency',
			[['amount_EUR', 'sum']],
			() => ({})
		);
		expect(g.rows.map((r) => r.cells.currency)).toEqual([
			'CZK',
			'USD',
			'EUR',
			'GBP'
		]);
		expect(g.rows[0].cells.amount_EUR).toBeCloseTo(4);
		expect(
			(g.rows[0].cells[GROUP_ROWS] as Record<string, unknown>[])[0].amount
		).toBe(100);
	});
});

describe('detection', () => {
	it('finds rate-named numeric fields and the base currency', () => {
		expect(detectRateField(rows)).toBe('exchangeRate');
		expect(detectRateField([{ key: 0, cells: { fx_rate: 2 } }])).toBe(
			'fx_rate'
		);
		expect(
			detectRateField([
				{ key: 0, cells: { taxRate: 0.2, conversionRate: 0.03 } }
			])
		).toBe('conversionRate');
		expect(
			detectRateField([{ key: 0, cells: { exchangeRate: 'n/a' } }])
		).toBeUndefined();
		expect(baseCurrency(rows, 'exchangeRate')).toBe('EUR');
	});
});
