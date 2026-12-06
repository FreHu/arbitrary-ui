// A table's `compute` option adds a column per formula, formatted by what the formula gives.
import { describe, expect, it } from 'vitest';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { heading, show, table } from '../table-testing';

const orders = [
	{ id: 1, price: 2.5, qty: 4, placed: '2026-12-01', delivered: '2026-12-05' },
	{ id: 2, price: 10, qty: 1, placed: '2026-12-02', delivered: '2026-12-03' }
];

const cells = (key: string) =>
	[...table().querySelectorAll(`tbody td[data-key="${key}"]`)].map((td) =>
		td.textContent?.trim()
	);

const options = (compute: Record<string, string>) =>
	parseAui(JSON.stringify({ $: { compute } }), 'en').auiOptions;

describe('computed columns', () => {
	it('shows a column per formula, after the data’s, a duration as one', async () => {
		await show(
			orders,
			options({ total: 'price * qty', 'lead time': 'delivered - placed' })
		);
		expect(heading('Total')).toBeTruthy();
		await expect.poll(() => cells('total')).toEqual(['10', '10']);
		const lead = cells('lead time');
		expect(lead[0]).toMatch(/4/);
		expect(lead[1]).toMatch(/1/);
		expect(lead[0]).not.toBe('345600000');
	});

	it('adds no column for a formula with a mistake, and keeps the table', async () => {
		await show(orders, options({ broken: 'price *', fine: 'qty + 1' }));
		await expect.poll(() => cells('fine')).toEqual(['5', '2']);
		expect(cells('broken')).toEqual([]);
	});
});
