// Holds an amount converted to another currency to one figure everywhere it shows: the cell, the footer, a group,
// its chart, a formula, `report`, and a copy of the file opened anew.
import { describe, expect, it } from 'vitest';
import { whole } from '@arbitrary-ui/core/infer/columns-testing';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { copyWithAddedFields } from '@arbitrary-ui/core/infer/data-copy';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { reportOf } from './report';
import { settingsApart, TableState } from './render/table/table-state.svelte';
import { random } from '@arbitrary-ui/core/infer/infer-testing';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
type Item = Record<string, unknown>;

/** Builds the state the page draws a table from. */
function stateOf(items: Item[], options: object) {
	const { auiOptions } = parseAui(JSON.stringify(options));
	const rows: Row[] = items.map((cells, key) => ({ key, cells }));
	return new TableState({
		rows: () => rows,
		columns: () => Object.keys(items[0]).map(columnKey),
		options: () => auiOptions.$,
		path: () => [],
		settings: settingsApart({ auiOptions, format: FORMAT, ids: new Map() })
	});
}

const report = (items: Item[], options: object) =>
	reportOf(items, parseAui(JSON.stringify(options)).auiOptions, FORMAT)[0];

/** Reads a file's text as the page does. */
const reopened = (text: string, name: string) =>
	parseResponse(text, name).value as Item[];

/** Lists $12.50 and €20.00 in each way a file writes them. */
const WAYS: [string, string, unknown, unknown, Item?][] = [
	['whole amounts', 'total', 12.5, 20],
	['cents', 'total_cents', 1250, 2000],
	['cents as text', 'total_cents', '1250', '2000'],
	['minor units', 'amountMinor', 1250, 2000],
	['micros', 'priceMicros', 12_500_000, 20_000_000],
	['text', 'total', '12.50', '20.00'],
	['Stripe', 'amount', 1250, 2000, { object: 'charge', livemode: true }],
	[
		'money objects',
		'total',
		{ amount: 12.5, currency: 'USD' },
		{ amount: 20, currency: 'EUR' }
	]
];

describe('an amount converted to euros', () => {
	const RATES: [string, object][] = [
		['a table of rates', { to: 'EUR', rates: { USD: 0.9 } }],
		['a rate in each item', { to: 'EUR', rate: 'fx' }]
	];
	for (const [how, convert] of RATES)
		it.each(WAYS)(
			`is one figure everywhere, by ${how}: %s`,
			(_, name, a, b, more) => {
				const items: Item[] = [
					{ id: 'a', team: 'x', [name]: a, currency: 'USD', fx: 0.9, ...more },
					{ id: 'b', team: 'x', [name]: b, currency: 'EUR', fx: 1, ...more }
				];
				const c = columnKey(`${name}_EUR`);
				const options = {
					$: { compute: { twice: `${c} * 2` } },
					[name]: { convert, aggregate: 'sum' }
				};
				const cm = stateOf(items, options).columns;
				const cells = cm.rows.map(
					(r) => cm.formatted(c, r.cells[c], r.cells).text
				);
				expect(cells).toEqual(['€11.25', '€20.00']);

				const { totals } = report(items, options);
				expect(totals).toHaveLength(1);
				expect(totals[0]).toMatchObject({
					column: c,
					value: 31.25,
					text: '€31.25'
				});
				expect(totals[0].leftOut).toBeUndefined();

				const twice = cm.rows.map((r) => r.cells.twice);
				expect(twice.map((v) => (v as { amount: number }).amount ?? v)).toEqual(
					[22.5, 40]
				);

				const { groups } = report(items, {
					...options,
					$: { groupBy: 'team', chart: 'bar', measure: c }
				});
				expect(groups!.list[0].measure.text).toBe('€31.25');
				expect(groups!.list[0].totals[0].text).toBe('€31.25');

				// The copy, opened with no aui file: only the column's name says what it holds.
				for (const [file, text] of [
					['o.json', JSON.stringify(items)],
					[
						'o.csv',
						typeof a === 'object'
							? undefined
							: [Object.keys(items[0]), ...items.map((x) => Object.values(x))]
									.map((l) => l.join(','))
									.join('\n')
					]
				] as const) {
					if (text === undefined) continue;
					const copy = copyWithAddedFields(
						text,
						file,
						parseAui(JSON.stringify({ [name]: { convert } })).auiOptions
					)!.text;
					const again = reopened(copy, file);
					const [total] = report(again, { [c]: { aggregate: 'sum' } }).totals;
					expect(total, copy).toMatchObject({ value: 31.25, text: '€31.25' });
				}
			}
		);

	it('says how many it could not convert', () => {
		const items = [
			{ id: 1, total: 10, currency: 'USD' },
			{ id: 2, total: 5, currency: 'GBP' },
			{ id: 3, total: 'on request', currency: 'USD' },
			{ id: 4, total: null, currency: 'USD' }
		];
		const options = {
			total: { convert: { to: 'EUR', rates: { USD: 0.9 } }, aggregate: 'sum' }
		};
		const [total] = report(items, options).totals;
		expect(total).toMatchObject({ text: '€9.00', leftOut: 2 });
		const shown = stateOf(items, options).rows.totals!.find((x) => x);
		expect(shown).toMatchObject({
			text: '€9.00',
			leftOut: { count: 2, of: 3, values: ['5', 'on request'] }
		});
	});

	it('and formulas over it and over its source total what their cells show', () => {
		const r = random(41);
		for (const [way, name, a, , more] of WAYS)
			for (const formula of [
				'X * 2',
				'X_EUR * 0.1',
				'X_EUR + X_EUR',
				'round(X * 1.5)',
				'X > 50000 ? X : 0',
				'max(X, 1000)',
				'id > 3 ? X_EUR : 0',
				'min(X_EUR, 200)',
				'-X'
			]) {
				const by = typeof a === 'number' ? a / 12.5 : 1;
				const items = Array.from({ length: 8 }, (_, id) => {
					const amount = whole(r, 100, 99_999) / 100;
					let v: unknown = Math.round(amount * by * 100) / 100;
					if (typeof a === 'string')
						v =
							name === 'total'
								? amount.toFixed(2)
								: String(Math.round(amount * 100));
					if (typeof a === 'object') v = { amount, currency: 'USD' };
					return { id, [name]: v, currency: 'USD', ...more };
				});
				const options = {
					$: { compute: { worked: formula.replaceAll('X', name) } },
					[name]: { convert: { to: 'EUR', rates: { USD: 0.5 } } },
					worked: { aggregate: 'sum' }
				};
				const cm = stateOf(items, options).columns;
				const c = columnKey('worked');
				const figure = (text: string) => Number(text.replace(/[^\d.-]/g, ''));
				const cells = cm.rows.map((x) =>
					figure(cm.formatted(c, x.cells[c], x.cells).text)
				);
				const total = report(items, options).totals.find(
					(t) => t.column === 'worked'
				)!;
				// Each cell is rounded to its cents.
				const apart = Math.abs(
					figure(total.text) - cells.reduce((s, n) => s + n, 0)
				);
				expect(apart, `${way}, ${formula}: ${total.text}`).toBeLessThan(0.05);
				if (formula !== 'X * 2' || way.startsWith('cents') || way === 'micros')
					continue;
				const shown = cm.rows.map((x) =>
					figure(cm.formatted(columnKey(name), x.cells[name], x.cells).text)
				);
				cells.forEach((n, i) =>
					expect(n, `${way}: twice ${shown[i]}`).toBeCloseTo(shown[i] * 2, 6)
				);
			}
	});

	it('totals a missing amount in the currency it would have had, and scales no amount by a number beside it', () => {
		const charges = [
			{ object: 'charge', livemode: true, amount: 2000, currency: 'usd' },
			{ object: 'charge', livemode: true, amount: 1000, currency: 'eur' },
			{ object: 'charge', livemode: true, amount: 5000, currency: 'pln' }
		];
		const [euros] = report(charges, {
			$: { compute: { euros: 'firstOf(amount_EUR, 0)' } },
			amount: { convert: { to: 'EUR', rates: { USD: 0.9, EUR: 1 } } },
			euros: { aggregate: 'sum' }
		}).totals.filter((t) => t.column === 'euros');
		expect(euros).toMatchObject({ value: 28, text: '€28.00' });

		const coupons = [
			{
				object: 'coupon',
				livemode: true,
				percent_off: 25,
				amount_off: null,
				currency: null
			},
			{
				object: 'coupon',
				livemode: true,
				percent_off: null,
				amount_off: 500,
				currency: 'usd'
			}
		];
		const options = {
			$: { compute: { discount: 'firstOf(percent_off, amount_off)' } },
			discount: { aggregate: 'max' }
		};
		const cm = stateOf(coupons, options).columns;
		const c = columnKey('discount');
		expect(
			cm.rows.map((r) => cm.formatted(c, r.cells[c], r.cells).text)
		).toEqual(['25', '$5.00']);
	});

	it('totals ordinary prices to the cent, where one has more digits', () => {
		const total = (prices: number[]) =>
			report(
				prices.map((price, id) => ({ id, price, currency: 'USD' })),
				{
					price: {
						convert: { to: 'EUR', rates: { USD: 0.9213 } },
						aggregate: 'sum'
					}
				}
			).totals[0];
		expect(total([19.99, 1.23456789])).toMatchObject({
			value: 19.5574074,
			text: '€19.56'
		});
		// Amounts that are all finer than a cent keep their digits.
		expect(total([0.000135, 0.00027]).text).toBe('€0.000373');
	});

	it.each(['min', 'max', 'median'])(
		'reads the %s as its own cell does',
		(aggregate) => {
			for (const prices of [
				[0.0125, 1.5, 4.2],
				[1.5, 3.499, 3.5],
				[1.5, 4.2, 12.3456]
			]) {
				const items = prices.map((price, id) => ({
					id,
					price,
					currency: 'USD'
				}));
				const cm = stateOf(items, {}).columns;
				const c = columnKey('price');
				const cells = cm.rows.map(
					(r) => cm.formatted(c, r.cells[c], r.cells).text
				);
				const [total] = report(items, { price: { aggregate } }).totals;
				expect(cells).toContain(total.text);
			}
		}
	);
});
