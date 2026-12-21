// The search index's cost over 100k rows: built on the first keystroke, reused on the next. Czech
// names take the slow path of folding letters beyond ASCII. Prints medians of five runs.
import { expect, test } from 'vitest';
import { detectShape } from './shape';
import { filterRows } from './search';

const NAMES = [
	'Žofie Dvořáková',
	'Jiří Šťastný',
	'Anna Nováková',
	'Petr Černý'
];

const median = (xs: number[]) => xs.sort((a, b) => a - b)[xs.length >> 1];

/** Makes the customer an object, as an API nests one: an ID and an e-mail of its own on every row. */
const nested = (i: number) => ({
	id: 100_000 + i,
	name: `Customer ${i % 997}`,
	email: `c${i}@example.com`,
	vip: i % 3 === 0,
	address: { city: ['Wien', 'Graz', 'Linz'][i % 3], zip: 10_000 + (i % 900) }
});

test.each([
	['ASCII names', (i: number) => `Customer ${i % 997}`],
	['Czech names', (i: number) => `${NAMES[i % 4]} ${i % 997}`],
	['nested customers', nested]
])('search over 100k rows, %s', (label, name) => {
	const data = Array.from({ length: 100_000 }, (_, i) => ({
		id: i,
		customer: name(i),
		status: ['paid', 'pending', 'shipped'][i % 3],
		amount: ((i * 7919) % 100000) / 100
	}));
	const shape = detectShape(data);
	if (shape.kind !== 'table') throw new Error(shape.kind);
	const first: number[] = [];
	const next: number[] = [];
	for (let k = 0; k < 5; k++) {
		const rows = shape.rows.slice();
		let t = performance.now();
		filterRows(rows, shape.columns, 'paid 12');
		first.push(performance.now() - t);
		t = performance.now();
		filterRows(rows, shape.columns, 'paid 123');
		next.push(performance.now() - t);
	}
	console.log(
		`${label}: first keystroke ${median(first).toFixed(0)} ms, next ${median(next).toFixed(1)} ms`
	);
	expect(first).toHaveLength(5);
});
