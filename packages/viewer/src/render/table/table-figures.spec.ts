import { describe, expect, it } from 'vitest';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { aggregate, commonFields } from '@arbitrary-ui/core/infer/table';
import { parseAui, type FieldOptions } from '@arbitrary-ui/core/infer/aui';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import {
	byCurrency,
	groupAverageText,
	groupedRows,
	groupFiguresPerCurrency,
	totalText
} from './table-figures';
import { reportOf } from '../../report';
import { mixedCurrencyOrders } from '../currency-testing';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
const amount = columnKey('amount');
const rowsOf = (list: Record<string, unknown>[]): Row[] =>
	list.map((cells, key) => ({ key, cells }));
const squash = (s: string) => s.replace(/\s+/g, ' ');

const mixed = rowsOf(mixedCurrencyOrders);

/** Writes the sum `v` of `amount` over `rows` as the footer does. */
const sumText = (rows: Row[], v: number) =>
	totalText(amount, 'sum', v, rows, {}, commonFields(rows), FORMAT, undefined);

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
				{},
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
			{},
			commonFields(rows),
			FORMAT,
			{ format: 'money', currency: 'EUR' }
		);
		expect(text).toBe('€30.00');
		expect(each).toBeUndefined();
	});

	describe('an average has one decimal more than the values, of money the decimals they have', () => {
		const average = (values: number[], options?: FieldOptions) => {
			const rows = rowsOf(values.map((n) => ({ amount: n })));
			const mean = aggregate(rows, amount, 'avg', {});
			return totalText(amount, 'avg', mean, rows, {}, {}, FORMAT, options).text;
		};
		it.each<[string, number[], FieldOptions | undefined, string]>([
			['money', [10, 20.5, 5.25], { currency: 'USD' }, '$11.92'],
			['whole amounts of money', [10, 20, 5], { currency: 'USD' }, '$11.67'],
			['yen', [100, 200, 200], { currency: 'JPY' }, '¥167'],
			['dinars', [1, 2, 2], { currency: 'KWD' }, 'KWD 1.667'],
			[
				'prices of three decimals',
				[1.459, 1.461, 1.456],
				{ currency: 'EUR' },
				'€1.459'
			],
			['less than one', [0.01, 0.01, 0.02], { currency: 'EUR' }, '€0.013'],
			['a loss', [-10, -20.5, -5.25], { currency: 'USD' }, '-$11.92'],
			[
				'prices below a cent',
				[0.0001, 0.0002, 0.0002],
				{ currency: 'USD' },
				'$0.00017'
			],
			[
				'one cent in 3,000 items',
				[0.01, ...Array<number>(2999).fill(0)],
				{ currency: 'USD' },
				'$0.000003'
			],
			['plain numbers', [10, 20.5, 5.25], undefined, '11.917'],
			['one that ends', [10, 20.5, 5.25, 3], { currency: 'USD' }, '$9.69'],
			[
				'stated decimals',
				[10, 20.5, 5.25],
				{ currency: 'USD', decimals: 1 },
				'$11.9'
			]
		])('%s', (_, values, options, text) => {
			expect(average(values, options)).toBe(text);
		});

		it('but a sum keeps the decimals of an amount written as text', () => {
			const { auiOptions } = parseAui('{ "wait": { "aggregate": "sum" } }');
			const items = [10, 5, '2.25'].map((wait, id) => ({ id, wait }));
			expect(reportOf(items, auiOptions, FORMAT)[0].totals[0].text).toBe(
				'17.25'
			);
		});

		it('and so has a median of money, and a deviation', () => {
			const rows = rowsOf([10.01, 10.02, 30, 40].map((n) => ({ amount: n })));
			const text = (fn: 'median' | 'stdev') =>
				totalText(
					amount,
					fn,
					aggregate(rows, amount, fn, {}),
					rows,
					{},
					{},
					FORMAT,
					{
						currency: 'USD'
					}
				).text;
			expect(text('median')).toBe('$20.01');
			expect(text('stdev')).toMatch(/^\$\d+\.\d\d$/);
		});

		it('in a group it is exact, for a sort and a copy, and shown rounded', () => {
			const rows = rowsOf(
				[10, 20.5, 5.25].map((n) => ({ city: 'Brno', amount: n }))
			);
			const [group] = groupedRows(
				rows,
				columnKey('city'),
				[[amount, 'avg']],
				undefined,
				FORMAT,
				undefined,
				() => ({})
			).rows;
			expect(group.cells.amount).toBe(35.75 / 3);
			expect(
				groupAverageText(group, amount, 'avg', {
					format: FORMAT,
					readsOf: () => ({}),
					optionsOf: () => ({ currency: 'USD' })
				})
			).toBe('$11.92');
		});
	});

	it('scales every figure as a multiplier scales the cells', () => {
		const rows = rowsOf([{ load: 1234 }, { load: 1 }, { load: 10 }]);
		const of = (
			fn: Parameters<typeof totalText>[1],
			v: number,
			options: FieldOptions = {}
		) =>
			totalText(columnKey('load'), fn, v, rows, {}, {}, FORMAT, {
				multiplier: 10_000,
				...options
			}).text;
		expect(of('sum', 1245)).toBe('12,450,000');
		expect(of('avg', 415)).toBe('4,150,000');
		expect(of('max', 1234)).toBe('12,340,000');
		// A count counts cells, whatever they are written in.
		expect(of('count', 3)).toBe('3');
		expect(squash(of('sum', 1245, { currency: 'EUR' }))).toBe('€12,450,000.00');
		expect(of('sum', 1245, { format: 'bytes' })).toBe(
			formatValue('load', 12_450_000, {}, FORMAT, { format: 'bytes' }).text
		);
		expect(of('sum', 1245, { multiplier: 0.01, format: 'percent' })).toBe(
			'12.45%'
		);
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
				{},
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
		undefined,
		() => ({})
	).rows;
	const look = {
		format: FORMAT,
		optionsOf: () => undefined,
		readsOf: () => ({})
	};

	it("writes a group's sum per currency, and a group's in one with that currency", () => {
		const out = groupFiguresPerCurrency(groups, [[amount, 'sum']], look);
		const figures = [...out.values()].map((m) => m.get(amount)!);
		expect(
			figures.map(({ text, ...f }) => ({ ...f, text: squash(text) }))
		).toEqual([
			{
				text: 'CZK 930.00 · €70.00',
				value: { CZK: 930, EUR: 70 },
				several: true
			},
			{ text: '€40.00', value: { EUR: 40 }, several: false }
		]);
	});

	it('writes nothing for counts, which add up across currencies', () => {
		expect(
			groupFiguresPerCurrency(groups, [[amount, 'count']], look).size
		).toBe(0);
	});
});
