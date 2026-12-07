import { describe, expect, it } from 'vitest';
import { withAddedFields } from './added-fields';
import type { AuiOptions } from './aui';

const orders = [
	{
		id: 'A',
		customer: { name: 'Ann', city: 'Brno' },
		lines: [
			{ sku: 'x', total: 10.1 },
			{ sku: 'y', total: 0.2 }
		],
		amount: 100,
		currency: 'CZK',
		rate: 0.04,
		placedAt: '2026-04-01T00:00:00Z',
		paidAt: '2026-04-02T12:00:00Z'
	},
	{
		id: 'B',
		customer: { name: 'Ben' },
		lines: [],
		amount: 50,
		currency: 'EUR',
		rate: 1,
		placedAt: '2026-04-03T00:00:00Z'
	}
];

/** Adds fields from options in the aui file's notation: column keys as plain strings. */
const addFields = (value: unknown, auiOptions: object, under?: object) =>
	withAddedFields(
		value,
		auiOptions as AuiOptions,
		under as AuiOptions | undefined
	);

const keys = (o: unknown) => Object.keys(o as object);
const rows = (v: unknown) => v as Record<string, unknown>[];

describe('fields the options add, written into the data', () => {
	it('a nested field and a formula follow the field they come from; the rest stays', () => {
		const { value, added } = addFields(orders, {
			$: {
				columns: ['...', 'customer.name'],
				compute: {
					'lines total': 'sum(lines[].total)',
					'lines count': 'count(lines[])'
				}
			}
		});
		expect(keys(rows(value)[0])).toEqual([
			'id',
			'customer',
			'customer.name',
			'lines',
			'lines total',
			'lines count',
			'amount',
			'currency',
			'rate',
			'placedAt',
			'paidAt'
		]);
		expect(rows(value)[0]).toMatchObject({
			customer: orders[0].customer,
			'customer.name': 'Ann',
			// The lines' totals in the order's currency: money, as the table shows them.
			'lines total': { amount: 10.3, currency: orders[0].currency },
			'lines count': 2
		});
		// An empty list sums to 0 in the order's currency, as it counts 0: the column stays money.
		expect(rows(value)[1]['lines total']).toEqual({
			amount: 0,
			currency: orders[1].currency
		});
		expect(added).toEqual([
			expect.objectContaining({
				path: [],
				fields: ['customer.name', 'lines total', 'lines count']
			})
		]);
	});

	it('the original document is left as it was', () => {
		const before = structuredClone(orders);
		addFields(orders, { $: { columns: ['id', 'customer.city'] } });
		expect(orders).toEqual(before);
	});

	it('a column the data already has is not written again: a copy of a copy is the same', () => {
		const auiOptions = { $: { columns: ['...', 'customer.name'] } };
		const once = addFields(orders, auiOptions);
		const twice = addFields(once.value, auiOptions);
		expect(twice.value).toEqual(once.value);
		expect(twice.added).toEqual([]);
	});

	it('converted money and time between dates, as the table computes them', () => {
		const { value } = addFields(orders, {
			amount: { convert: { to: 'EUR', rate: 'rate' } },
			$: { compute: { 'paid after': 'paidAt - placedAt' } }
		});
		const [a, b] = rows(value);
		expect(keys(a).slice(-4)).toEqual([
			'rate',
			'placedAt',
			'paidAt',
			'paid after'
		]);
		expect(keys(a).indexOf('amount_EUR')).toBe(keys(a).indexOf('amount') + 1);
		expect([a.amount_EUR, b.amount_EUR]).toEqual([4, 50]);
		expect([a['paid after'], b['paid after']]).toEqual([36 * 3600_000, null]);
	});

	it('tables inside rows and inside objects, each by its own path', () => {
		const doc = {
			shop: 'S',
			orders: orders.map((o) => ({ id: o.id, lines: o.lines }))
		};
		const { value, added } = addFields(doc, {
			'$.orders': { compute: { 'lines count': 'count(lines[])' } },
			'$.orders[].lines': { columns: ['...', 'sku'] },
			'$.orders[].lines[].total': { convert: { to: 'EUR', rates: {} } }
		});
		const out = value as { orders: Record<string, unknown>[] };
		expect(out.orders[0]['lines count']).toBe(2);
		// The inner table's conversion has no currency to go by: empty, but there.
		expect(out.orders[0].lines).toEqual([
			{
				sku: 'x',
				total: 10.1,
				total_EUR: null
			},
			{
				sku: 'y',
				total: 0.2,
				total_EUR: null
			}
		]);
		expect(added.map((a) => a.path)).toEqual([
			['orders'],
			['orders', 0, 'lines']
		]);
	});

	it('records keyed by id gain the fields under their keys', () => {
		const byId = Object.fromEntries(orders.map((o) => [o.id, o]));
		const third = {
			...orders[1],
			id: 'C',
			customer: { name: 'Cleo' }
		};
		const { value } = addFields(
			{ ...byId, C: third },
			{ $: { columns: ['...', 'customer.name'] } }
		);
		const out = value as Record<string, Record<string, unknown>>;
		expect(['A', 'B', 'C'].map((k) => out[k]['customer.name'])).toEqual([
			'Ann',
			'Ben',
			'Cleo'
		]);
	});

	it('a masked field stays masked, also where a column adds it', () => {
		const { value } = addFields(orders, {
			name: { mask: 'redact' },
			$: { columns: ['...', 'customer.name'] }
		});
		expect(rows(value)[0].customer).toEqual({ name: '••••••••', city: 'Brno' });
		expect(rows(value)[0]['customer.name']).toBe('••••••••');
	});

	it("a schema's options apply beneath the reader's", () => {
		const { value } = addFields(
			orders,
			{ $: { columns: ['...', 'customer.city'] } },
			{ $: { columns: ['...', 'customer.name'] } }
		);
		expect(keys(rows(value)[0])).toContain('customer.city');
		expect(keys(rows(value)[0])).not.toContain('customer.name');
	});

	it('a value shown some other way than a table gains nothing', () => {
		const translations = { en: { hi: 'Hi' }, cs: { hi: 'Ahoj' } };
		const { value, added } = addFields(translations, {
			$: { columns: ['...', 'hi.x'] }
		});
		expect(value).toBe(translations);
		expect(added).toEqual([]);
	});
});
