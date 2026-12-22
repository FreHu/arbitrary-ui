import { describe, expect, it } from 'vitest';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { commonFields } from '@arbitrary-ui/core/infer/table';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import {
	byCurrency,
	groupedRows,
	groupFiguresPerCurrency,
	totalText
} from './table-figures';
import { mixedCurrencyOrders } from '../currency-testing';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const amount = columnKey('amount');
const rowsOf = (list: Record<string, unknown>[]): Row[] =>
	list.map((cells, key) => ({ key, cells }));
const squash = (s: string) => s.replace(/\s+/g, ' ');

const mixed = rowsOf(mixedCurrencyOrders);

/** Writes the sum `v` of `amount` over `rows` as the footer does. */
const sumText = (rows: Row[], v: number) =>
	totalText(amount, 'sum', v, rows, commonFields(rows), FORMAT, undefined);

describe('totalText', () => {
	it('writes a sum over amounts in several currencies once per currency, each by its code', () => {
		const { text, mixed: each } = sumText(mixed, 1040);
		expect(squash(text)).toBe('CZK 930.00 · €110.00');
		expect(each).toEqual({ CZK: 930, EUR: 110 });
	});

	it('writes a sum over one currency plainly', () => {
		const euros = mixed.filter((r) => r.cells.currency === 'EUR');
		expect(sumText(euros, 110)).toEqual({ text: '€110.00' });
	});

	it('writes a count as a count, whatever the column holds', () => {
		expect(
			totalText(
				amount,
				'count',
				1234,
				mixed,
				commonFields(mixed),
				FORMAT,
				undefined
			)
		).toEqual({ text: '1,234' });
	});

	it('writes a total of plain numbers in the scale its cells have', () => {
		const rows = rowsOf([{ amount: 1.25 }, { amount: 2.5 }]);
		expect(sumText(rows, 3.75).text).toBe('3.75');
	});

	it('writes amounts in a currency the options set plainly, though no row names one', () => {
		const rows = rowsOf([{ amount: 10 }, { amount: 20 }]);
		const { text, mixed: each } = totalText(
			amount,
			'sum',
			30,
			rows,
			commonFields(rows),
			FORMAT,
			{ format: 'money', currency: 'EUR' }
		);
		expect(text).toBe('€30.00');
		expect(each).toBeUndefined();
	});

	describe('over money objects, which carry their currency', () => {
		const money = (amount: number, currency: string) => ({
			amount: { amount, currency }
		});
		const medianText = (rows: Row[]) =>
			totalText(
				amount,
				'median',
				20,
				rows,
				commonFields(rows),
				FORMAT,
				undefined
			);

		it('writes a median over several currencies once per currency', () => {
			const rows = rowsOf([
				money(10, 'EUR'),
				money(20, 'EUR'),
				money(30, 'EUR'),
				money(1000, 'CZK')
			]);
			const { text, mixed: each } = medianText(rows);
			expect(squash(text)).toBe('CZK 1,000.00 · €20.00');
			expect(each).toEqual({ CZK: 1000, EUR: 20 });
		});

		it('writes a median over one currency in it', () => {
			const rows = rowsOf([money(10, 'EUR'), money(30, 'EUR')]);
			expect(medianText(rows)).toEqual({ text: '€20.00' });
		});
	});
});

describe('byCurrency', () => {
	it('splits rows by currency, in code order, rows naming none last', () => {
		const rows = rowsOf([
			{ amount: 1, currency: 'USD' },
			{ amount: 2 },
			{ amount: 3, currency: 'CZK' },
			{ amount: 4, currency: 'EUR' },
			{ amount: 5, currency: 'CZK' }
		]);
		expect(
			byCurrency(rows, amount, undefined).map((p) => [
				p.currency,
				p.rows.map((r) => r.cells.amount)
			])
		).toEqual([
			['CZK', [3, 5]],
			['EUR', [4]],
			['USD', [1]],
			['', [2]]
		]);
	});

	it('gives one part for rows in one currency', () => {
		const euros = mixed.filter((r) => r.cells.currency === 'EUR');
		expect(byCurrency(euros, amount, undefined)).toEqual([
			{ currency: 'EUR', rows: euros }
		]);
	});
});

describe('groupFiguresPerCurrency', () => {
	const groups = groupedRows(
		mixed,
		columnKey('city'),
		[[amount, 'sum']],
		undefined,
		FORMAT,
		undefined
	).rows;
	const byCity = (out: Map<Row['key'], Map<string, string>>) =>
		Object.fromEntries(
			groups.flatMap((g) => {
				const texts = out.get(g.key);
				return texts ? [[g.cells.city, squash(texts.get(amount) ?? '')]] : [];
			})
		);

	it("writes a group's sum per currency where its rows mix them, and nothing for a group in one", () => {
		const out = groupFiguresPerCurrency(
			groups,
			[[amount, 'sum']],
			FORMAT,
			() => undefined
		);
		expect(byCity(out)).toEqual({ Prague: 'CZK 930.00 · €70.00' });
	});

	it('writes nothing for counts, which add up across currencies', () => {
		expect(
			groupFiguresPerCurrency(
				groups,
				[[amount, 'count']],
				FORMAT,
				() => undefined
			).size
		).toBe(0);
	});
});
