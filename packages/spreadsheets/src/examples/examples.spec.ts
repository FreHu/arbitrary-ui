import { readFile } from '@arbitrary-ui/core/input/decode';
import { install } from '@arbitrary-ui/core/plugins';
import { describe, expect, it } from 'vitest';
import { spreadsheetsCore } from '../core';
import { spreadsheetsExamples } from './index';
import workbook from './01-tables/43-excel-workbook.xlsx?inline';

describe('the workbook example', () => {
	install(spreadsheetsCore);

	it('is listed among the tables', () => {
		expect(
			spreadsheetsExamples.find((x) => x.id === '43-excel-workbook')
		).toMatchObject({ name: 'Excel workbook', category: '01-tables' });
	});

	it('opens as a table per sheet, dates as text and codes with their leading zeros', async () => {
		const bytes = await (await fetch(workbook)).blob();
		const doc = (await readFile(new File([bytes], '43-excel-workbook.xlsx')))
			.value as Record<string, Record<string, unknown>[]>;
		expect(Object.keys(doc)).toEqual(['Orders', 'Customers', 'Monthly totals']);
		const [order] = doc.Orders;
		expect(Object.keys(order)).toEqual([
			'Order',
			'Ordered',
			'Shipped',
			'Customer no.',
			'Amount',
			'Discount',
			'Paid'
		]);
		expect(order.Ordered).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(order.Shipped).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:00:00$/);
		expect(order['Customer no.']).toMatch(/^0\d{5}$/);
		expect(doc.Customers.some((c) => String(c.Postcode).startsWith('0'))).toBe(
			true
		);
		// An empty cell is a missing field, as in a CSV.
		expect(doc['Monthly totals'][0]).not.toHaveProperty('Change');
	});
});
