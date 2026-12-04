import { describe, expect, it } from 'vitest';
import {
	fillAddedColumns,
	isDurationPath,
	leafPaths,
	listLabel,
	listPaths,
	listPathOf,
	addedColumnSource
} from './added-columns';
import { valueAt } from './guards';
import { rowsOf } from './infer-testing';
import { formatValue } from './values';

const rows = [
	{
		key: 0,
		cells: {
			id: 1,
			customer: { name: 'Cleo', address: { city: 'Prague', geo: { lat: 50 } } },
			payment: { amount: 12.5, currency: 'EUR' },
			tags: ['a']
		}
	},
	{
		key: 1,
		cells: {
			id: 2,
			customer: { name: 'Bob' },
			payment: null,
			tags: []
		}
	}
];

describe('addedColumn', () => {
	it('reads paths and lists primitive leaves a few levels down', () => {
		expect(valueAt(rows[0].cells, ['customer', 'address', 'city'])).toBe(
			'Prague'
		);
		expect(valueAt(rows[1].cells, ['payment', 'amount'])).toBeUndefined();
		expect(leafPaths(rows, 'customer')).toEqual([
			'customer.name',
			'customer.address.city',
			'customer.address.geo.lat'
		]);
		expect(leafPaths(rows, 'payment')).toEqual([
			'payment.amount',
			'payment.currency'
		]);
		expect(leafPaths(rows, 'tags')).toEqual([]);
	});
	it('a list inside an object lends its items’ fields as a joined column', () => {
		const log = rowsOf([
			{
				data: {
					message: {
						role: 'system',
						content: [{ type: 'text', text: 'You are an agent.' }]
					}
				}
			},
			{
				data: {
					message: {
						role: 'user',
						content: [{ type: 'text', text: 'Hello.' }]
					}
				}
			}
		]);
		expect(leafPaths(log, 'data')).toEqual([
			'data.message.role',
			'data.message.content[].type',
			'data.message.content[].text'
		]);
		expect(addedColumnSource('data.message.content[].text', ['data'])).toBe(
			'data'
		);
		expect(
			listLabel(listPathOf('data.message.content[].text')!, (k) => k)
		).toContain('text');
		const { rows: out } = fillAddedColumns(log, [
			'data.message.content[].text'
		]);
		expect(out[1].cells['data.message.content[].text']).toBe('Hello.');
	});
	it('a addedColumn needs its root column', () => {
		expect(addedColumnSource('customer.name', ['id', 'customer'])).toBe(
			'customer'
		);
		expect(addedColumnSource('customer.name', ['id'])).toBeUndefined();
		expect(addedColumnSource('customer', ['customer'])).toBeUndefined();
	});
	const { rows: out, parents } = fillAddedColumns(rows, [
		'customer.name',
		'payment.amount'
	]);
	it('adds columns, keeps the source, missing values are null', () => {
		expect(out[0].cells['customer.name']).toBe('Cleo');
		expect(out[1].cells['payment.amount']).toBeNull();
		expect(out[0].cells.customer).toBe(rows[0].cells.customer);
		expect(rows[0].cells).not.toHaveProperty(['customer.name']);
		const parent = parents.get(out[0].key)!.get('payment.amount');
		expect(
			formatValue('payment.amount', 12.5, parent, { locale: 'en-US' }).text
		).toBe('€12.50');
	});
	it('rows that already carry the column are reused', () => {
		expect(fillAddedColumns(out, ['customer.name']).rows).toBe(out);
	});
});

describe('list addedColumns', () => {
	const orders = [
		{
			key: 0,
			cells: {
				id: 'ORD-1',
				lineItems: [
					{
						name: 'Desk Lamp',
						quantity: 1,
						total: 49.99,
						currency: 'EUR'
					},
					{
						name: 'Water Bottle',
						quantity: 2,
						total: 69.98,
						currency: 'EUR'
					}
				]
			}
		},
		{ key: 1, cells: { id: 'ORD-2', lineItems: [] } },
		{ key: 2, cells: { id: 'ORD-3', lineItems: null } }
	];
	it('parses paths, and refuses what they are not', () => {
		expect(listPathOf('lineItems[].total:sum')).toEqual({
			list: ['lineItems'],
			field: ['total'],
			of: 'sum'
		});
		expect(listPathOf('order.lines[].product.name')).toMatchObject({
			list: ['order', 'lines'],
			field: ['product', 'name'],
			of: 'list'
		});
		expect(listPathOf('lineItems[]:count')?.of).toBe('count');
		expect(listPathOf('lineItems[]')).toBeUndefined();
		expect(listPathOf('customer.name')).toBeUndefined();
		expect(addedColumnSource('lineItems[].name', ['id', 'lineItems'])).toBe(
			'lineItems'
		);
	});
	it('sums big integers with the rest, as a column total does', () => {
		const { rows: out } = fillAddedColumns(
			rowsOf([{ lines: [{ n: 5n }, { n: 2 }] }]),
			['lines[].n:sum']
		);
		expect(out[0].cells['lines[].n:sum']).toBe(7);
	});
	it('joins, sums and counts the items', () => {
		const { rows: out, parents } = fillAddedColumns(orders, [
			'lineItems[].name',
			'lineItems[].total:sum',
			'lineItems[]:count'
		]);
		expect(out[0].cells['lineItems[].name']).toBe('Desk Lamp, Water Bottle');
		expect(out[0].cells['lineItems[].total:sum']).toBe(119.97);
		expect(out[0].cells['lineItems[]:count']).toBe(2);
		// Nothing to calculate from reads as missing, not as a null in the data.
		expect(out[1].cells['lineItems[].name']).toBeUndefined();
		expect(out[1].cells['lineItems[]:count']).toBe(0);
		expect(out[2].cells['lineItems[]:count']).toBeUndefined();
		// A summed price keeps its currency: the first item lends its siblings.
		const sum = formatValue(
			'lineItems[].total:sum',
			119.97,
			parents.get(0)!.get('lineItems[].total:sum')
		);
		expect(sum.kind).toBe('money');
		expect(sum.text).toContain('€');

		// When items carry no currency, a sum takes the row's (direct or nested like payment.currency),
		// and mixed currencies across items stay a bare number.
		const rowCurrencyRows = [
			{
				key: 0,
				cells: {
					payment: { currency: 'EUR' },
					lineItems: [{ total: 10 }, { total: 20 }]
				}
			},
			{
				key: 1,
				cells: {
					payment: { currency: 'EUR' },
					lineItems: [
						{ total: 10, currency: 'USD' },
						{ total: 20, currency: 'EUR' }
					]
				}
			}
		];
		const withRowCurrency = fillAddedColumns(rowCurrencyRows, [
			'lineItems[].total:sum'
		]);
		const fromRow = formatValue(
			'lineItems[].total:sum',
			30,
			withRowCurrency.parents.get(0)!.get('lineItems[].total:sum')
		);
		expect(fromRow.kind).toBe('money');
		expect(fromRow.text).toContain('€');
		const mixedItems = formatValue(
			'lineItems[].total:sum',
			30,
			withRowCurrency.parents.get(1)!.get('lineItems[].total:sum')
		);
		expect(mixedItems.kind).toBe('number');
	});
	it('offers text fields as lists, numbers also as sums, and a count', () => {
		expect(listPaths(orders, 'lineItems')).toEqual([
			'lineItems[].name',
			'lineItems[].quantity',
			'lineItems[].quantity:sum',
			'lineItems[].total',
			'lineItems[].total:sum',
			'lineItems[].currency',
			'lineItems[]:count'
		]);
		expect(listPaths(orders, 'id')).toEqual([]);
	});
	it('time between dates: since the previous, between columns, across a list', () => {
		const events = [
			{ key: 0, cells: { status: 'paid', at: '2026-07-14T23:18:00Z' } },
			{ key: 1, cells: { status: 'pending', at: '2026-07-13T11:18:00Z' } },
			{ key: 2, cells: { status: 'shipped', at: '2026-07-16T11:18:00Z' } },
			{ key: 3, cells: { status: 'lost', at: null } }
		];
		const hour = 3_600_000;
		const since = fillAddedColumns(events, ['at:since']).rows;
		// In time order, whatever order the rows come in; the earliest and the undated have none.
		expect(since.map((r) => r.cells['at:since'])).toEqual([
			36 * hour,
			undefined,
			36 * hour,
			undefined
		]);
		const orders2 = [
			{
				key: 0,
				cells: {
					placedAt: '2026-07-13T11:18:00Z',
					deliveredAt: '2026-07-17T23:18:00Z',
					history: events.map((e) => e.cells)
				}
			}
		];
		const out = fillAddedColumns(orders2, [
			'placedAt→deliveredAt',
			'history[].at:span'
		]).rows[0].cells;
		expect(out['placedAt→deliveredAt']).toBe(108 * hour);
		expect(out['history[].at:span']).toBe(72 * hour);
		expect(listPaths(orders2, 'history')).toContain('history[].at:span');
		expect(
			addedColumnSource('placedAt→deliveredAt', ['placedAt', 'deliveredAt'])
		).toBe('placedAt');
		expect(addedColumnSource('placedAt→nope', ['placedAt'])).toBeUndefined();
		expect(isDurationPath('at:since')).toBe(true);
		expect(isDurationPath('lineItems[].total:sum')).toBe(false);
		// A duration formats as one once the column's options say so; the tooltip is exact.
		const gap = formatValue(
			'at:since',
			36 * hour,
			undefined,
			{ locale: 'en-US' },
			{ format: 'duration', sourceUnit: 'ms' }
		);
		expect(gap.text).toBe('1.5 d');
		expect(gap.title).toBe('1 d 12 h · 129,600,000 ms');
		// A joined list keeps its items, so each can be formatted like its field.
		const { items } = fillAddedColumns(orders2, ['history[].at']);
		expect(items.get(0)?.get('history[].at')).toEqual([
			'2026-07-14T23:18:00Z',
			'2026-07-13T11:18:00Z',
			'2026-07-16T11:18:00Z'
		]);
	});
	it('labels say where the value comes from', () => {
		const name = (k: string) => k[0].toUpperCase() + k.slice(1);
		expect(listLabel(listPathOf('lineItems[].total:sum')!, name)).toBe(
			'LineItems · Σ Total'
		);
		expect(listLabel(listPathOf('lineItems[]:count')!, name)).toBe(
			'LineItems · Count'
		);
	});
});
