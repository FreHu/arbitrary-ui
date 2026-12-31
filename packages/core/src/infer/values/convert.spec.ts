import { describe, expect, it } from 'vitest';
import {
	addConvertedColumns,
	baseCurrency,
	convertValue,
	detectRateField
} from './convert';
import { aggregate, commonFields, GROUP_ROWS, groupRows } from '../table';
import { formatValue } from '../values';
import type { FieldOptions } from '../aui';
import { hangLooks, rowLooks } from './cell-looks';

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

const CZK = (amount: number) => ({ amount, currency: 'CZK' });

describe('convertValue', () => {
	it('multiplies by a per-row rate, or divides', () => {
		expect(
			convertValue(CZK(100), rows[0].cells, { to: 'EUR', rate: 'exchangeRate' })
		).toBeCloseTo(4);
		expect(
			convertValue(
				CZK(100),
				{ czkPerEur: 25 },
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
		expect(convertValue(CZK(100), rows[0].cells, c)).toBeCloseTo(4);
		expect(convertValue({ amount: 5, currency: 'EUR' }, rows[2].cells, c)).toBe(
			5
		);
		expect(
			convertValue({ amount: 7, currency: 'GBP' }, rows[3].cells, c)
		).toBeUndefined();
	});
	it('rounds to the target currency minor units, dropping float noise', () => {
		const cells = { currency: 'USD', exchangeRate: 0.9213 };
		expect(
			convertValue({ amount: 1595.92, currency: 'USD' }, cells, {
				to: 'EUR',
				rate: 'exchangeRate'
			})
		).toBe(1470.32);
		expect(
			convertValue(CZK(2139.46), { r: 0.0398 }, { to: 'EUR', rate: 'r' })
		).toBe(85.15);
		expect(
			convertValue(
				{ amount: 100, currency: 'EUR' },
				{ r: 162.37 },
				{ to: 'JPY', rate: 'r' }
			)
		).toBe(16237);
		expect(convertValue({ amount: 1 }, { r: 1 / 3 }, { rate: 'r' })).toBe(
			0.3333
		);
	});
	it('missing rate, zero divisor, non-numbers', () => {
		expect(
			convertValue({ amount: 7, currency: 'GBP' }, rows[3].cells, {
				to: 'EUR',
				rate: 'exchangeRate'
			})
		).toBeUndefined();
		expect(
			convertValue({ amount: 1 }, { r: 0 }, { rate: 'r', divide: true })
		).toBeUndefined();
		expect(
			convertValue(undefined, rows[0].cells, { rate: 'exchangeRate' })
		).toBeUndefined();
	});
});

describe('converts the amount the cell shows', () => {
	const EUR = { to: 'EUR', rates: { USD: 0.9, EUR: 1 } };
	type Case = [string, unknown, Record<string, unknown>?, FieldOptions?];
	/** Converts one cell to euros at 0.9, beside what the page shows in it. */
	function converted([name, value, beside, options]: Case) {
		const cells = { [name]: value, currency: 'USD', ...beside };
		const { rows, columns } = addConvertedColumns(
			[{ key: 0, cells }],
			new Map([[name, EUR]]),
			() => options
		);
		return {
			cell: formatValue(name, value, cells, { locale: 'en-US' }, options).text,
			value: rows[0].cells[columns.get(name)!],
			cells: rows[0].cells
		};
	}

	it.each([
		['total', 12.5],
		['total_cents', 1250],
		['total_cents', '1250'],
		['total_cents', '1,250.00'],
		['total_pence', 1250],
		['amountMinor', 1250],
		['priceMicros', 12_500_000],
		['total', '12.50'],
		['total', { amount: 12.5, currency: 'USD' }],
		['total', { amount: '12.50', currencyCode: 'USD' }],
		['amount', 1250, { object: 'charge', livemode: true }],
		['unit_amount', 1250, { object: 'price', livemode: true, currency: 'usd' }],
		['total', 0.0125, {}, { multiplier: 1000 }],
		// A stated multiplier replaces what the name says.
		['total_cents', 0.0125, {}, { multiplier: 1000 }],
		['total_cents', 12.5, {}, { multiplier: 1 }],
		['total_usd', 12.5, { currency: 'EUR' }],
		['total', 12.5, { currency: undefined }, { currency: 'USD' }],
		['total', 12.5, { currency: 'EUR', total_currency: 'USD' }]
	] as Case[])('%s: %o beside %o, options %o', (...c) => {
		const { cell, value } = converted(c);
		expect(cell).toBe('$12.50');
		expect(value).toBe(11.25);
	});

	it('reads thousands in a text, and digits past the cents where the amount has them', () => {
		expect(converted(['total', '1,234.50']).value).toBe(1111.05);
		expect(converted(['cost_micros', 135]).cell).toBe('$0.000135');
		expect(converted(['cost_micros', 135]).value).toBe(0.000122);
		expect(converted(['amount', 1e-18]).value).toBe(1e-18);
		expect(converted(['amount', '0.000000000000000002']).value).toBe(2e-18);
		// Yen have no minor unit: 1250 of them are 1250.
		const yen = { currency: 'JPY' };
		expect(
			addConvertedColumns(
				[{ key: 0, cells: { amountMinor: 1250, ...yen } }],
				new Map([['amountMinor', { to: 'EUR', rates: { JPY: 0.01 } }]]),
				() => undefined
			).rows[0].cells.amountMinor_EUR
		).toBe(12.5);
	});

	it('keeps the small amounts of a currency without a minor unit', () => {
		const btc = { to: 'BTC', rates: { USD: 0.00001 } };
		expect(convertValue({ amount: 12.5, currency: 'USD' }, {}, btc)).toBe(
			0.000125
		);
	});

	it('goes by a workbook cell’s own look: its currency, and a percentage is no amount', () => {
		const amounts = (['money', 'percent'] as const).map((format) => {
			const cells = { total: 12.5 };
			const look =
				format === 'money' ? { format, currency: 'USD' } : { format };
			const [looks] = rowLooks({
				looks: [look],
				patterns: [{ total: 0 }],
				rows: []
			});
			hangLooks(cells, looks);
			return addConvertedColumns(
				[{ key: 0, cells }],
				new Map([['total', EUR]]),
				() => undefined
			).rows[0].cells.total_EUR;
		});
		expect(amounts).toEqual([11.25, null]);
	});

	it('goes by the number where an option shows it as one', () => {
		const { cell, value } = converted([
			'total_cents',
			1250,
			{},
			{ format: 'number' }
		]);
		expect(cell).toBe('1,250');
		expect(value).toBe(1125);
	});

	it.each([
		['total', 'on request'],
		['total', '9%'],
		['total', 'PT45M'],
		['total', null],
		['total', { amount: 5, note: 'net' }],
		['total', '6,420'],
		['total', 12.5, { currency: 'GBP' }],
		['total', 12.5, { currency: undefined }],
		['total', '1.420', {}, { unread: true }]
	] as Case[])('gives nothing for %s: %o beside %o, options %o', (...c) => {
		expect(converted(c).value).toBeNull();
	});

	it.each([
		['total_cents', 1250],
		['amountMinor', 1250],
		['priceMicros', 12_500_000],
		['amount', 1250, { object: 'charge', livemode: true }]
	] as Case[])(
		'gives whole euros, which the name alone reads as such: %s',
		(...c) => {
			const { cells } = converted(c);
			const name = `${c[0]}_EUR`;
			const text = formatValue(name, cells[name], cells, { locale: 'en-US' });
			expect(text.text).toBe('€11.25');
			const again = addConvertedColumns(
				[{ key: 0, cells }],
				new Map([[name, { to: 'USD', rates: { EUR: 2 } }]]),
				() => undefined
			);
			expect(again.rows[0].cells[`${name}_USD`]).toBe(22.5);
		}
	);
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

describe('a column of amounts finer than a cent', () => {
	it('is rounded alike in every row: a file drops the last zero of 0.000270', () => {
		const amounts = [0.000135, 0.00027, 19.99, 5];
		const { rows: out } = addConvertedColumns(
			amounts.map((amount, key) => ({
				key,
				cells: { amount, currency: 'USD' }
			})),
			new Map([['amount', { to: 'EUR', rates: { USD: 0.9213 } }]]),
			() => undefined
		);
		// Prices in whole cents stay in cents beside them.
		expect(out.map((r) => r.cells.amount_EUR)).toEqual([
			0.000124, 0.000249, 18.42, 4.61
		]);
	});
});

describe('detection', () => {
	it('keeps a rate field with an odd value among its numbers', () => {
		const words: Record<number, string> = { 300: '', 301: 'N/A' };
		const odd = Array.from({ length: 600 }, (_, i) => ({
			key: i,
			cells: { fx_rate: words[i] ?? 1.08 }
		}));
		expect(detectRateField(odd)).toBe('fx_rate');
	});

	it('finds a rate field the first rows don’t have', () => {
		const late = Array.from({ length: 600 }, (_, i) => ({
			key: i,
			cells: i < 499 ? {} : { fx_rate: 2 }
		}));
		expect(detectRateField(late)).toBe('fx_rate');
	});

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
