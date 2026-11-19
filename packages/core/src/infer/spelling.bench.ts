import { expect, test } from 'vitest';
import { numberSpellings } from './spelling';

// Measures how long the outline waits for an opened row's number spellings in 100,000 rows: the top
// level, the first row, and the last, which the scan reaches only past every row before it.
const text = JSON.stringify(
	Array.from({ length: 100_000 }, (_, i) => ({
		id: i,
		customer: `Customer ${i % 997}`,
		note: 'brackets ] and } inside a string',
		amount: ((i * 7919) % 100000) / 100,
		lines: [{ sku: i, qty: 2 }],
		createdAt: new Date(1_700_000_000_000 + i * 60_000).toISOString()
	})),
	null,
	2
);

test('numberSpellings across 100,000 rows', () => {
	for (const [label, path] of [
		['top level, 100 shown', []],
		['first row', [0]],
		['middle row', [50_000]],
		['last row', [99_999]]
	] as const) {
		const start = performance.now();
		expect(numberSpellings(text, 'json', [...path], 100)).toBeDefined();
		console.log(
			`${(text.length / 1e6).toFixed(1)} MB, ${label}: ${(performance.now() - start).toFixed(1)} ms`
		);
	}
});
