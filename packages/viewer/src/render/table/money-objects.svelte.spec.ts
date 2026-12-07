// Money that states its currency in the cell ({ amount, currency }) charts and totals as a plain amount
// beside a currency field does: in its currency, and once per currency where there are several.
import { describe, expect, it } from 'vitest';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import { show } from '../table-testing';

const cities = ['Brno', 'Prague', 'Vienna'];
/** Makes 30 orders, three cities in turn, each order's total in the next of `currencies`. */
const orders = (currencies: string[]) =>
	Array.from({ length: 30 }, (_, i) => ({
		order: `ORD-${i}`,
		city: cities[i % 3],
		total: {
			amount: (i * 37) % 200,
			currency: currencies[i % currencies.length]
		}
	}));
/** Takes the same orders with the amount and its currency in fields of their own. */
const flat = (currencies: string[]) =>
	orders(currencies).map(({ total, ...o }) => ({
		...o,
		total: total.amount,
		currency: total.currency
	}));
const grouped = {
	$: { groupBy: columnKey('city'), chart: 'bar', measure: columnKey('total') },
	'$[].total': { aggregate: 'sum' }
} as const;
const squash = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ');
const footer = () =>
	squash(document.querySelector('td.au-tf[data-key="total"]')?.textContent);
const bars = () => squash(document.querySelector('.au-bars')?.textContent);

describe('money objects', () => {
	it('get a strip of their amounts under the heading', async () => {
		await show(orders(['EUR']), { $: { valueDistribution: true } });
		const heading = document.querySelector('th[data-key="total"]');
		expect(
			heading?.querySelector('.au-distribution, svg, [role="img"]')
		).not.toBeNull();
	});

	it('chart and total by group in their currency', async () => {
		await show(orders(['EUR']), grouped);
		await expect.poll(bars).toContain('€995.00');
		expect(footer()).toContain('€2,895.00');
	});

	it('chart each currency apart, and total each from the orders', async () => {
		await show(orders(['EUR', 'CZK']), grouped);
		await expect.poll(bars).toContain('CZK 775.00');
		expect(footer()).toContain('CZK 1,525.00 · €1,370.00');
	});
});

describe('a grouped table’s total over several currencies', () => {
	it('adds each currency apart, from the items, as the groups do', async () => {
		await show(flat(['EUR', 'CZK']), grouped);
		expect(footer()).toContain('CZK 1,525.00 · €1,370.00');
	});
});
