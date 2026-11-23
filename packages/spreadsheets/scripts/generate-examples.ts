/**
 * Writes spreadsheets' examples to packages/spreadsheets/src/examples/. Deterministic: re-running
 * produces identical files. `npm run examples` runs it after the app's own.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { runnerImport } from 'vite';
import {
	cents,
	CITIES,
	DAY,
	HOUR,
	random,
	round
} from '../../../scripts/lib/random-data.ts';

const OUT = join(import.meta.dirname, '..', 'src', 'examples');

// The builder imports the package's modules without extensions, as Vite resolves them.
const { tableXlsx } = (
	await runnerImport<typeof import('../src/infer/xlsx-build.ts')>(
		'./packages/spreadsheets/src/infer/xlsx-build.ts',
		{ configFile: false, logLevel: 'silent' }
	)
).module;

const EUR = '[$€-407] #,##0.00';
const utc = (y: number, m: number, d: number) =>
	new Date(Date.UTC(y, m - 1, d));

/**
 * Builds a shop's export as a workbook, a sheet per table: orders, customers, monthly totals. Its
 * number formats are what an Excel author sets: dates with and without a time, euros, percentages,
 * and codes kept as text for their leading zeros.
 */
function shopWorkbook() {
	const r = random(43);
	const customers = Array.from({ length: 12 }, (_, i) => ({
		no: String(417 + i * 13).padStart(6, '0'),
		name: r.person().name,
		city: r.pick(CITIES),
		postcode: String(r.int(1000, 30000)).padStart(5, '0'),
		since: utc(r.int(2019, 2025), r.int(1, 12), 1),
		limit: r.int(2, 20) * 500
	}));
	const orders = Array.from({ length: 40 }, (_, i) => {
		const ordered = utc(2026, 1, 1 + Math.floor((i * 180) / 40) + r.int(0, 3));
		const shipped =
			i < 36
				? new Date(ordered.getTime() + r.int(1, 4) * DAY + r.int(8, 17) * HOUR)
				: null;
		return {
			id: `SO-${10421 + i}`,
			ordered,
			shipped,
			customer: r.pick(customers).no,
			amount: cents(20 + r.small() * 1800),
			discount: r.pick([0, 0, 0.05, 0.1, 0.15]),
			paid: shipped !== null && r.chance(0.85)
		};
	});
	const months = Array.from({ length: 6 }, (_, i) => {
		const of = orders.filter((o) => o.ordered.getUTCMonth() === i);
		return {
			month: utc(2026, i + 1, 1),
			count: of.length,
			revenue: cents(of.reduce((n, o) => n + o.amount * (1 - o.discount), 0))
		};
	});
	return tableXlsx([
		{
			name: 'Orders',
			columns: [
				{ heading: 'Order' },
				{ heading: 'Ordered', format: 'dd.mm.yyyy' },
				{ heading: 'Shipped', format: 'yyyy-mm-dd hh:mm' },
				{ heading: 'Customer no.', format: '@' },
				{ heading: 'Amount', format: EUR },
				{ heading: 'Discount', format: '0%' },
				{ heading: 'Paid' }
			],
			rows: orders.map((o) => [
				o.id,
				o.ordered,
				o.shipped,
				o.customer,
				o.amount,
				o.discount,
				o.paid
			])
		},
		{
			name: 'Customers',
			columns: [
				{ heading: 'Customer no.', format: '@' },
				{ heading: 'Name' },
				{ heading: 'City' },
				{ heading: 'Postcode', format: '@' },
				{ heading: 'Customer since', format: 'mmm yyyy' },
				{ heading: 'Credit limit', format: '#,##0' }
			],
			rows: customers.map((c) => [
				c.no,
				c.name,
				c.city,
				c.postcode,
				c.since,
				c.limit
			])
		},
		{
			name: 'Monthly totals',
			columns: [
				{ heading: 'Month', format: 'mmmm yyyy' },
				{ heading: 'Orders', format: '#,##0' },
				{ heading: 'Revenue', format: EUR },
				{ heading: 'Change', format: '0.0%' }
			],
			rows: months.map((m, i) => [
				m.month,
				m.count,
				m.revenue,
				i === 0 ? null : round(m.revenue / months[i - 1].revenue - 1, 4)
			])
		}
	]);
}

const path = join(OUT, '01-tables', '43-excel-workbook.xlsx');
mkdirSync(dirname(path), { recursive: true });
writeFileSync(path, shopWorkbook());
console.log('wrote spreadsheets: 01-tables/43-excel-workbook');
