import { describe, expect, it } from 'vitest';
import { unknownFields } from './fields-read';

const orders = [
	{
		id: 1,
		lines: [
			{ sku: 'a', qty: 1, price: 5, product: { name: 'A' } },
			{ sku: 'b', qty: 2, price: 10, gift: true }
		],
		checks: { fast: { score: 1 }, safe: { score: 2 } }
	},
	{ id: 2, lines: [], customer: { name: 'Eva' } }
];
const known = new Set(['id', 'lines', 'checks', 'customer']);
const unknown = (formula: string, items: Record<string, unknown>[] = orders) =>
	unknownFields(formula, items, known);

describe('unknownFields', () => {
	it.each([
		['sum(lines[].prce)', 'lines[].prce', 'lines[].price'],
		['count(lines[prce > 1])', 'lines[].prce', 'lines[].price'],
		['sum(lines[].(prce * qty))', 'lines[].prce', 'lines[].price'],
		['sum(lines[qty > 1].prce)', 'lines[].prce', 'lines[].price'],
		['lines[0].skuu', 'lines[].skuu', 'lines[].sku'],
		[
			'join(lines[].product.nme)',
			'lines[].product.nme',
			'lines[].product.name'
		],
		['sum(checks[].scor)', 'checks[].scor', 'checks[].score'],
		['customer.nme', 'customer.nme', 'customer.name'],
		['lines[@.qyt > 1]', 'lines[].qyt', 'lines[].qty'],
		['lines[qty > row.idd]', 'idd', 'id'],
		['idd + 1', 'idd', 'id']
	])('finds the field %s reads that nothing has', (formula, name, close) => {
		expect(unknown(formula)).toEqual([{ name, suggestion: close }]);
	});

	it('leaves alone a field that only some items have', () => {
		expect(unknown('count(lines[gift])')).toEqual([]);
		expect(unknown('customer.name')).toEqual([]);
	});

	it('says nothing where no list has an item to tell by', () => {
		const empty = [{ id: 1, lines: [] }, { id: 2 }];
		expect(unknown('sum(lines[].prce)', empty)).toEqual([]);
		expect(unknown('customer.nme', empty)).toEqual([]);
	});

	it('names a field once, and only the list where that is what is missing', () => {
		expect(unknown('sum(lines[].prce) + max(lines[].prce)')).toHaveLength(1);
		expect(unknown('sum(linez[].prce)')).toEqual([
			{ name: 'linez', suggestion: 'lines' }
		]);
	});

	it('leaves alone a field the formula asks for with has()', () => {
		expect(unknown("sum(lines[].(has(@, 'discount') ? discount : 0))")).toEqual(
			[]
		);
		expect(unknown("has(row, 'note') ? note : ''")).toEqual([]);
	});

	it('stops at the first item that has the field', () => {
		let read = 0;
		const items = Array.from({ length: 1000 }, (_, id) => ({
			id,
			get lines() {
				read++;
				return [{ price: 1 }];
			}
		}));
		expect(unknown('sum(lines[].price)', items)).toEqual([]);
		expect(read).toBeLessThan(3);
	});
});
