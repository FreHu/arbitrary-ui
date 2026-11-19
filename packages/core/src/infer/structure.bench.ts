import { expect, test } from 'vitest';
import { structureOf, type Field } from './structure';

// Measures how long the structure of a document takes, and how many boxes it comes to: 100,000 rows of
// 10 fields, and any file named by STRUCTURE_FILE (a big OpenAPI spec, a log) to try it on.
// Run: npx vitest bench --run --reporter=verbose packages/core/src/infer/structure.bench.ts

const rows = Array.from({ length: 100_000 }, (_, i) => ({
	id: 100_000 + i,
	customer: `Customer ${i % 997}`,
	status: ['paid', 'pending', 'shipped'][i % 3],
	amount: ((i * 7919) % 100000) / 100,
	lines: Array.from({ length: (i % 3) + 1 }, (_, j) => ({
		sku: `S${j}`,
		qty: j + 1
	})),
	createdAt: new Date(1_700_000_000_000 + i * 60_000).toISOString(),
	...(i % 10 ? {} : { coupon: `C${i}` })
}));

/** Counts the boxes the structure draws: one per object, list and map shape. */
function boxes(root: Field): number {
	let n = 0;
	const todo: Field[] = [root];
	// A merge can leave two fields sharing a shape: each shape counts once.
	const seen = new Set<object>();
	while (todo.length) {
		const f = todo.pop()!;
		if (seen.has(f)) continue;
		seen.add(f);
		if (f.object && !seen.has(f.object)) {
			seen.add(f.object);
			n++;
			todo.push(...f.object.fields.values());
		}
		if (f.list) {
			n++;
			todo.push(f.list.item);
		}
		if (f.map) {
			n++;
			todo.push(f.map.value);
		}
	}
	return n;
}

function time(label: string, value: unknown) {
	const start = performance.now();
	const root = structureOf(value);
	const ms = performance.now() - start;
	console.log(`${label}: ${ms.toFixed(0)} ms, ${boxes(root)} boxes`);
	return root;
}

test('structureOf on 100,000 rows', () => {
	const root = time('100,000 rows', rows);
	expect(root.list!.item.object!.fields.get('coupon')!.count).toBe(10_000);
});

// Node only: the browser run has no file system, and no STRUCTURE_FILE in its environment.
const file = import.meta.env.STRUCTURE_FILE;
test.skipIf(!file)('structureOf on STRUCTURE_FILE', async () => {
	const text = (
		(await import(/* @vite-ignore */ `${file}?raw`)) as { default: string }
	).default;
	time(`${(text.length / 1e6).toFixed(1)} MB file`, JSON.parse(text));
});
