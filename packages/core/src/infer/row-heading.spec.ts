import { describe, expect, it } from 'vitest';
import { rowHeadingOf } from './row-heading';
import { columnKey } from './shape';

type Rows = Record<string, unknown>[];
const headingOf = (rows: Rows, title?: string) =>
	rowHeadingOf(rows, Object.keys(rows[0] ?? {}).map(columnKey), title);
const rows = (of: (i: number) => Record<string, unknown>, count = 20): Rows =>
	Array.from({ length: count }, (_, i) => of(i));

describe('the column that heads its rows', () => {
	it('is the one the title option names, whatever it holds', () => {
		const orders = rows((i) => ({ id: i, customer: 'Eva Novak' }));
		expect(headingOf(orders, 'customer')).toBe('customer');
		expect(headingOf(orders, 'gone')).toBe('id');
	});
	it('is a name before a code, and a code before an ID', () => {
		const item = (i: number) => ({ id: i, sku: `S-${i}`, name: `Lamp ${i}` });
		expect(headingOf(rows(item))).toBe('name');
		expect(headingOf(rows((i) => ({ ...item(i), name: 'Lamp' })))).toBe('sku');
	});
	it('is the order’s ID, not whose it is nor what was bought', () => {
		expect(
			headingOf(
				rows((i) => ({
					customer: ['Eva Novak', 'Li Wei'][i % 2],
					customer_id: i % 2,
					product_name: ['Lamp', 'Desk', 'Chair'][i % 3],
					order_id: `000${i}`,
					status: 'paid'
				}))
			)
		).toBe('order_id');
	});
	it('may be a name two people share', () => {
		const people = rows((i) => ({ id: i, name: `Person ${Math.max(1, i)}` }));
		expect(headingOf(people)).toBe('name');
	});
	it('is none where nothing names the rows', () => {
		for (const of of [
			(i: number) => ({ city: `City ${i}`, sales: i }),
			(i: number) => ({ id: i % 5, sales: i }),
			(i: number) => ({ id: i || null, sales: i }),
			(i: number) => ({ title: `${i} ${'long '.repeat(20)}` }),
			(i: number) => ({ type: `t${i}` })
		])
			expect(headingOf(rows(of))).toBeUndefined();
		expect(headingOf([])).toBeUndefined();
	});
	it('reads the first rows of a large table alone', () => {
		let read = 0;
		const many = rows(
			(i) => ({
				get id() {
					read++;
					return i;
				}
			}),
			5000
		);
		expect(headingOf(many)).toBe('id');
		expect(read).toBeLessThanOrEqual(1000);
	});
});
