import { describe, expect, it } from 'vitest';
import orders from '@arbitrary-ui/examples/01-tables/03-orders-with-exchange-rates.json';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { bodyRows, show } from './table-testing';

describe('a page size hint', () => {
	it('pages a table', async () => {
		await show(orders, { $: { pageSize: 50 } });
		expect(bodyRows()).toHaveLength(50);
	});

	it('pages a grouped table', async () => {
		await show(orders, {
			$: { pageSize: 50, groupBy: columnKey('orderNumber') }
		});
		await expect
			.poll(() => document.querySelectorAll('.au-grouped ~ * tbody tr').length)
			.toBe(50);
	});
});
