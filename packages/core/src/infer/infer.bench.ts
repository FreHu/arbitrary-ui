import { expect, test } from 'vitest';
import { detectShape, type Row } from './shape';
import { filterRows } from './search';
import { sortRows } from './table';
import { formatValue } from './values';

const N = 100_000;
const data = Array.from({ length: N }, (_, i) => ({
	id: i,
	customer: `Customer ${i % 997}`,
	status: ['paid', 'pending', 'shipped'][i % 3],
	amount: ((i * 7919) % 100000) / 100,
	currency: 'EUR',
	createdAt: new Date(1_700_000_000_000 + i * 60_000).toISOString(),
	tags: i % 2 ? ['a', 'b'] : []
}));
const json = JSON.stringify(data);
const shape = detectShape(data);
const rows: Row[] = shape.kind === 'table' ? shape.rows : [];
const columns = shape.kind === 'table' ? shape.columns : [];

// Six benchmarks over 100k rows outlast the default test timeout.
test(`${N} rows`, { timeout: 600_000 }, async ({ bench }) => {
	const results = await bench.compare(
		bench('JSON.parse', () => {
			JSON.parse(json);
		}),
		bench('detectShape', () => {
			detectShape(data);
		}),
		bench('filterRows first keystroke (builds index)', () => {
			filterRows(rows.slice(), columns, 'paid 12');
		}),
		bench('filterRows next keystroke', () => {
			filterRows(rows, columns, 'paid 12');
		}),
		bench('sortRows by amount', () => {
			sortRows(rows, 'amount', 'desc');
		}),
		bench('formatValue x 10k money cells', () => {
			for (let i = 0; i < 10_000; i++) formatValue('amount', i / 3, data[i]);
		})
	);
	expect(results).toBeTruthy();
});
