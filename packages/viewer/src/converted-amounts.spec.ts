// Holds an amount converted to another currency to one figure everywhere it shows: the cell, the footer, a group,
// its chart, a formula, `report`, and a copy of the file opened anew.
import { describe, expect, it } from 'vitest';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { copyWithAddedFields } from '@arbitrary-ui/core/infer/data-copy';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { reportOf } from './report';
import { settingsApart, TableState } from './render/table/table-state.svelte';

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
	['Stripe', 'amount', 1250, 2000, { object: 'charge' }],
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
});
