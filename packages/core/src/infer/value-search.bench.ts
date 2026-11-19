import { expect, test } from 'vitest';
import { searchValues, type ValueQuery } from './value-search';

// Measures one document search over 100,000 rows of 7 fields, its keys collected and not: what matching
// the keys costs. Predicted: up to twice the time with keys, as a table has a key per value.
//   npx vitest run --project core packages/core/src/infer/value-search.bench.ts
const rows = Array.from({ length: 100_000 }, (_, i) => ({
	id: i,
	customer: `Customer ${i % 997}`,
	city: ['Prague', 'Brno', 'Vienna', 'Berlin'][i % 4],
	status: ['paid', 'pending', 'shipped'][i % 3],
	amount: ((i * 7919) % 100000) / 100,
	currency: 'EUR',
	createdAt: new Date(1_700_000_000_000 + i * 60_000).toISOString()
}));

const QUERIES: ValueQuery[] = [
	{ text: 'prague' },
	{ text: 'customer 99' },
	{ text: 'city' },
	{ text: '^Cust.*7$', regex: true }
];

test('searchValues across 100,000 rows', () => {
	for (const keys of [false, true])
		for (const q of QUERIES) {
			const times: number[] = [];
			let total = 0;
			for (let run = 0; run < 5; run++) {
				const start = performance.now();
				total = searchValues(rows, { ...q, keys }).total;
				times.push(performance.now() - start);
			}
			times.sort((a, b) => a - b);
			expect(total).toBeGreaterThanOrEqual(0);
			console.log(
				`${keys ? 'keys+values' : 'values    '} "${q.text}"${q.regex ? ' (regex)' : ''}: ${total} matches, median ${times[2].toFixed(0)} ms`
			);
		}
});
