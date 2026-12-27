// Holds a formula that only names a column to that column: `x` and `max(x, x)` show, total and group as `x` does,
// whether the file holds it, a formula gives it or a conversion does. What a number counts in follows it through both.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { reportOf } from './report';
import kept from './figures-kept.json';

const FORMAT: FormatOptions = { locale: 'en-US', timeZone: 'UTC' };
type Item = Record<string, unknown>;

/** Gives what the cells of column `c` read, as groups by it name them, and its total. */
function shown(
	items: Item[],
	options: Record<string, object>,
	c: string,
	aggregate: string
) {
	const { auiOptions } = parseAui(
		JSON.stringify({
			...options,
			$: { ...options.$, groupBy: c },
			[c]: { ...options[c], aggregate }
		})
	);
	const [table] = reportOf(items, auiOptions, FORMAT);
	return {
		cells: table.groups?.list.map((g) => g.label),
		total: table.totals.find((t) => t.column === c)?.text,
		problems: table.formulaProblems
	};
}

/** Lists columns beyond the ones figures-kept.json holds: a name, its values, its options, the fields beside it. */
const COLUMNS: [string, string, unknown[], object?, Item[]?][] = [
	['cents', 'total_cents', [1999, 500]],
	['cents with a scale stated', 'total_cents', [1999, 5], { multiplier: 1 }],
	['micros', 'cost_micros', [1_500_000, 250_000]],
	[
		'minor units, dollars beside yen',
		'amountMinor',
		[1999, 500],
		undefined,
		[{ currency: 'USD' }, { currency: 'JPY' }]
	],
	[
		'Stripe',
		'amount',
		[2000, 550],
		undefined,
		[
			{ object: 'charge', currency: 'usd' },
			{ object: 'charge', currency: 'usd' }
		]
	],
	[
		'thousands of euros',
		'revenue',
		[120, 50],
		{ multiplier: 1000 },
		[{ currency: 'EUR' }, { currency: 'EUR' }]
	],
	[
		'a missing currency',
		'amount',
		[20, 10, 5],
		undefined,
		[{ currency: 'EUR' }, {}, { currency: 'USD' }]
	],
	['clocks', 'length', ['45:00', '1:30:00']],
	['a rate that is a fraction', 'conversionRate', [0.02, 0.05]],
	['a stated percent', 'cpu_percent', [0.4, 3], { format: 'percent' }],
	['percentages beside a number', 'discount', ['4%', '31%', 1200]],
	['weights', 'weightKg', [2, 5]],
	['texts of lengths', 'took', ['PT45M', 'PT2H']]
];

const ALL = [
	...COLUMNS,
	...(
		kept as {
			what: string;
			name: string;
			values: unknown[];
			options?: object;
			beside?: Item;
		}[]
	).map((k): (typeof COLUMNS)[number] => [
		k.what,
		k.name,
		k.values,
		k.options,
		k.values.map(() => k.beside ?? {})
	])
];

/** Lists the columns whose name says more than a formula hands on yet: `it.fails` until it does. */
const NAMED = new Set([
	...['cents', 'cents beside a currency', 'micros', 'clocks', 'weights'],
	...['a rate that is a fraction', 'percentages beside a number'],
	...['area codes', 'line numbers with one zero first', 'years'],
	...['volumes as text', 'big volumes as text', 'four decimals'],
	...['negative numbers', 'number format on text', 'prices as text'],
	...['temperatures', 'text of digits', 'thousands of euros']
]);

describe.each(ALL)('%s', (what, name, values, own = {}, beside = []) => {
	const items = values.map((v, i) => ({
		id: `r${i}`,
		[name]: v,
		...beside[i]
	}));
	(NAMED.has(what) ? it.fails : it)('in a formula', () => {
		for (const [formula, aggregate] of [
			[name, 'sum'],
			[name, 'max'],
			[`max(${name}, ${name})`, 'sum'],
			[`max(${name}, ${name})`, 'max']
		]) {
			const options = { [name]: own };
			const column = shown(items, options, name, aggregate);
			const computed = shown(
				items,
				{ ...options, $: { compute: { again: formula } } },
				'again',
				aggregate
			);
			expect(computed, aggregate).toEqual(column);
			// A formula's column in another formula.
			const twice = shown(
				items,
				{
					...options,
					$: { compute: { again: formula, more: 'max(again, again)' } }
				},
				'more',
				aggregate
			);
			expect(twice, aggregate).toEqual(column);
		}
	});
});

it('a converted column, from cents and from whole amounts', () => {
	for (const [name, values] of [
		['total_cents', [1999, 500]],
		['total', [19.99, 5]]
	] as const) {
		const items = values.map((v, i) => ({ id: i, [name]: v, currency: 'USD' }));
		const options = {
			[name]: { convert: { to: 'EUR', rates: { USD: 0.9 } } }
		};
		const column = shown(items, options, `${name}_EUR`, 'sum');
		expect(column.total).toBe('€22.49');
		for (const formula of [`${name}_EUR`, `max(${name}_EUR, ${name}_EUR)`])
			expect(
				shown(
					items,
					{ ...options, $: { compute: { again: formula } } },
					'again',
					'sum'
				)
			).toEqual(column);
	}
});
