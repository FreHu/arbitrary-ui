import { describe, expect, it } from 'vitest';
import { dateOffers, listOffers, offerFormula } from './added-formulas';
import { computeColumns } from './formula/table';
import type { Row } from './shape';

const rows: Row[] = [
	{
		key: 0,
		cells: {
			placed: '2026-12-01T10:00:00Z',
			delivered: '2026-12-03T10:00:00Z',
			lineItems: [
				{ sku: 'A', total: 10, at: '2026-12-01' },
				{ sku: 'B', total: '2.50', at: '2026-12-04' }
			]
		}
	},
	{
		key: 1,
		cells: {
			placed: '2026-12-02T10:00:00Z',
			delivered: '2026-12-02T12:00:00Z',
			lineItems: []
		}
	}
];

describe('formula offers', () => {
	it('offers a list’s amount totals, date spans and count, as formulas that run', () => {
		const offers = listOffers(rows, 'lineItems');
		const formulas = Object.fromEntries(
			offers.map((o) => [
				o.of + (('field' in o && o.field[0]) || ''),
				offerFormula(o)
			])
		);
		expect(formulas).toEqual({
			sumtotal: 'sum(lineItems[].total)',
			spanat: 'max(lineItems[].at) - min(lineItems[].at)',
			count: 'count(lineItems[])'
		});
		const run = computeColumns(
			rows,
			['lineItems'],
			{ t: formulas.sumtotal, n: formulas.count, s: formulas.spanat },
			() => undefined
		);
		expect(run.problems).toEqual([]);
		expect(run.rows[0].cells).toMatchObject({
			t: 12.5,
			n: 2,
			s: 3 * 86_400_000
		});
	});

	it('offers a date’s time since the item before and until each other date', () => {
		const [since, between] = dateOffers('placed', ['placed', 'delivered']).map(
			offerFormula
		);
		expect([since, between]).toEqual(['since(placed)', 'delivered - placed']);
		const run = computeColumns(
			rows,
			['placed', 'delivered'],
			{ since, between },
			() => undefined
		);
		expect(run.rows.map((r) => [r.cells.since, r.cells.between])).toEqual([
			[undefined, 2 * 86_400_000],
			[86_400_000, 2 * 3_600_000]
		]);
	});

	it('offers a record of records keyed by id as a list, but not one item’s fields', () => {
		const keyed: Row[] = [
			{
				key: 0,
				cells: {
					checks: { '2.1': { score: 1 }, '2.2': { score: 0 } },
					customer: { name: 'Ann', tier: 2 }
				}
			}
		];
		const offers = listOffers(keyed, 'checks').map(offerFormula);
		expect(offers).toEqual(['sum(checks[].score)', 'count(checks[])']);
		const run = computeColumns(
			keyed,
			['checks'],
			{ total: offers[0] },
			() => undefined
		);
		expect(run.rows[0].cells.total).toBe(1);
		expect(listOffers(keyed, 'customer')).toEqual([]);
	});

	it('writes a name that isn’t plain in backticks', () => {
		expect(offerFormula({ of: 'count', list: ['line items'] })).toBe(
			'count(`line items`[])'
		);
	});
});

describe('a list that first fills far down the table', () => {
	it('gets its totals offered', () => {
		const late: Row[] = Array.from({ length: 600 }, (_, i) => ({
			key: i,
			cells: i < 499 ? {} : { lines: [{ total: i }] }
		}));
		expect(listOffers(late, 'lines').map((o) => o.of)).toEqual([
			'sum',
			'count'
		]);
	});
});

describe('an odd value among a list’s items', () => {
	/** A list per order, its `total` a number but for an empty text and an `N/A`. */
	const words: Record<number, string> = { 300: '', 301: 'N/A' };
	const odd: Row[] = Array.from({ length: 600 }, (_, i) => ({
		key: i,
		cells: { lines: [{ total: words[i] ?? 3 }] }
	}));

	it('leaves the field its total', () => {
		expect(listOffers(odd, 'lines').map((o) => o.of)).toEqual(['sum', 'count']);
	});

	it('offers none where the field is mostly words', () => {
		const mostly: Row[] = odd.map((r, i) => ({
			key: r.key,
			cells: { lines: [{ total: i < 500 ? 'free' : 3 }] }
		}));
		expect(listOffers(mostly, 'lines').map((o) => o.of)).toEqual(['count']);
	});
});
