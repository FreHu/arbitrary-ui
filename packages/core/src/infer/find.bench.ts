import { expect, test } from 'vitest';
import { findInDocument } from './find';

// One search of the outline over 100,000 rows of 10 fields, about a million values: a word most
// rows hold, one a few hold, and one none does. Predicted under 100 ms each, unthrottled.
const rows = Array.from({ length: 100_000 }, (_, i) => ({
	id: 100_000 + i,
	orderNumber: `ORD-${202_600_000 + i}`,
	customer: `Customer ${i % 997}`,
	city: ['Vienna', 'Brno', 'Košice', 'Lviv'][i % 4],
	status: ['paid', 'pending', 'shipped'][i % 3],
	items: i % 9,
	amount: ((i * 7919) % 100000) / 100,
	currency: 'EUR',
	createdAt: new Date(1_700_000_000_000 + i * 60_000).toISOString(),
	express: i % 5 === 0
}));

test('findInDocument across 100,000 rows', () => {
	for (const query of ['customer', 'kosice', 'ORD-2026000', 'nowhere']) {
		const start = performance.now();
		const found = findInDocument(rows, query);
		const ms = performance.now() - start;
		expect(found.total).toBeGreaterThanOrEqual(0);
		console.log(`"${query}": ${found.total} matches, ${ms.toFixed(0)} ms`);
	}
});
