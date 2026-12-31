import { describe, expect, it, onTestFinished } from 'vitest';
import {
	addedKeys,
	fillAddedColumns,
	leafPaths,
	listLabel,
	listPaths,
	listPathOf,
	addedColumnSource
} from './added-columns';
import { valueAt } from './guards';
import { rowsOf } from './infer-testing';
import { DEFAULT_SAMPLE_SIZE, setSampleSize } from './sample.svelte';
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
	it('a keyed table whose keys hold a dot gives its columns filled', () => {
		const sections = rowsOf([
			{ scores: { '2.1': { score: 7 }, '2.10': { score: 9 }, 2: { x: 1 } } },
			{ scores: { '2.1': { score: 8 } } }
		]);
		expect(leafPaths(sections, 'scores')).toContain('scores.2.1.score');
		const { rows: filled } = fillAddedColumns(sections, [
			'scores.2.1.score',
			'scores.2.10.score',
			'scores.2.x'
		]);
		expect(filled.map((r) => r.cells['scores.2.1.score'])).toEqual([7, 8]);
		expect(filled[0].cells['scores.2.10.score']).toBe(9);
		expect(filled[0].cells['scores.2.x']).toBe(1);
		expect(addedKeys(sections, 'scores', 'scores.2.1.score')).toEqual([
			'2.1',
			'score'
		]);
	});
	it('a column whose name holds a dot is the source of what is added from it', () => {
		expect(addedColumnSource('v1.2.name', ['v1', 'v1.2'])).toBe('v1.2');
		const { rows: filled } = fillAddedColumns(
			rowsOf([{ 'v1.2': { name: 'a' } }]),
			['v1.2.name']
		);
		expect(filled[0].cells['v1.2.name']).toBe('a');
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
	it('parses a joined list’s path, and refuses what isn’t one: a total or a count is a formula', () => {
		expect(listPathOf('order.lines[].product.name')).toEqual({
			list: ['order', 'lines'],
			field: ['product', 'name']
		});
		expect(listPathOf('lineItems[].total:sum')).toBeUndefined();
		expect(listPathOf('lineItems[]:count')).toBeUndefined();
		expect(listPathOf('lineItems[]')).toBeUndefined();
		expect(listPathOf('customer.name')).toBeUndefined();
		expect(addedColumnSource('lineItems[].name', ['id', 'lineItems'])).toBe(
			'lineItems'
		);
	});
	it('joins the items’ values, and keeps them for formatting one by one', () => {
		const { rows: out, items } = fillAddedColumns(orders, ['lineItems[].name']);
		expect(out[0].cells['lineItems[].name']).toBe('Desk Lamp, Water Bottle');
		expect(items.get(0)?.get('lineItems[].name')).toEqual([
			'Desk Lamp',
			'Water Bottle'
		]);
		// Nothing to join reads as missing, not as a null in the data.
		expect(out[1].cells['lineItems[].name']).toBeUndefined();
	});
	it('offers each field of the items as a joined column', () => {
		expect(listPaths(orders, 'lineItems')).toEqual([
			'lineItems[].name',
			'lineItems[].quantity',
			'lineItems[].total',
			'lineItems[].currency'
		]);
		expect(listPaths(orders, 'id')).toEqual([]);
	});
	it('labels say where the value comes from', () => {
		const name = (k: string) => k[0].toUpperCase() + k.slice(1);
		expect(listLabel(listPathOf('lineItems[].name')!, name)).toBe(
			'LineItems · Name'
		);
	});
});

describe('a column that first fills far down the table', () => {
	/** A log whose `err`, `causes` and keyed `scores` first appear on line 500. */
	const log = Array.from({ length: 600 }, (_, i) => ({
		key: i,
		cells:
			i < 499
				? { msg: 'ok' }
				: {
						msg: 'failed',
						err: { code: 'E1', message: 'No route' },
						causes: [{ name: 'dns' }],
						scores: { '2.1': { score: 3 } }
					}
	}));

	it('lends the table its fields', () => {
		expect(leafPaths(log, 'err')).toEqual(['err.code', 'err.message']);
		expect(listPaths(log, 'causes')).toEqual(['causes[].name']);
	});

	it('splits a path at the keys it holds', () => {
		expect(addedKeys(log, 'scores', 'scores.2.1.score')).toEqual([
			'2.1',
			'score'
		]);
	});

	it('is read as far as the reader’s sample goes, from where it fills', () => {
		onTestFinished(() => setSampleSize(DEFAULT_SAMPLE_SIZE));
		const late = (i: number, field: string) => ({
			key: i,
			cells: { err: i < 499 ? undefined : { [field]: 1 } }
		});
		const rows = Array.from({ length: 800 }, (_, i) =>
			late(i, i < 700 ? 'code' : 'stack')
		);
		setSampleSize(100);
		expect(leafPaths(rows, 'err')).toEqual(['err.code']);
		setSampleSize(400);
		expect(leafPaths(rows, 'err')).toEqual(['err.code', 'err.stack']);
	});
});
