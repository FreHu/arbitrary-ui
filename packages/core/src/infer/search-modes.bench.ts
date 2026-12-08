import { expect, it } from 'vitest';
import { searchIndex } from './search';
import { detectShape, type Row } from './shape';
import { EN_UTC } from './infer-testing';
import { exampleText, hasExample } from '../examples-testing';
import { parseJson } from './json';

// Times a table's search over a million orders (the 100k example repeated, each with its own id and
// order number): building the index's two passes, then each query, with how many items it keeps.
// Printed, to compare ways of matching; asserts nothing about the numbers.
const N = 1_000_000;
const QUERIES = ['4', '2026', '100064', '1830.91', 'ann', 'vienna 4', 'mar'];

it.runIf(hasExample('fixtures/huge-table.json'))(
	'table search over a million orders',
	{ timeout: 600_000 },
	async () => {
		const base = parseJson(
			await exampleText('fixtures/huge-table.json')
		) as Record<string, unknown>[];
		const orders = Array.from({ length: N }, (_, i) => ({
			...base[i % base.length],
			id: 100_000 + i,
			orderNumber: `ORD-${String(i).padStart(9, '0')}`
		}));
		const shape = detectShape(orders);
		if (shape.kind !== 'table') throw new Error('not a table');
		const rows: Row[] = shape.rows;
		const median = (xs: number[]) =>
			[...xs].sort((a, b) => a - b)[xs.length >> 1];
		const lines: string[] = [];

		// The index is built once per rows array: three fresh copies give three builds.
		const builds: { raw: number; shown: number }[] = [];
		let index = searchIndex(rows, shape.columns, EN_UTC);
		for (let run = 0; run < 3; run++) {
			index = searchIndex(rows.slice(), shape.columns, EN_UTC);
			const t = performance.now();
			let rawAt = 0;
			index.step(() => {
				if (!rawAt && index.rawDone) rawAt = performance.now();
				return false;
			});
			const end = performance.now();
			builds.push({ raw: (rawAt || end) - t, shown: end - (rawAt || t) });
		}
		lines.push(
			`index: raw pass ${median(builds.map((b) => b.raw)).toFixed(0)} ms, shown pass ${median(builds.map((b) => b.shown)).toFixed(0)} ms`
		);
		for (const q of QUERIES) {
			const times: number[] = [];
			let kept = 0;
			for (let run = 0; run < 5; run++) {
				const t = performance.now();
				kept = index.matcher(q).update().length;
				times.push(performance.now() - t);
			}
			lines.push(
				`"${q}": ${kept.toLocaleString('en')} items in ${median(times).toFixed(0)} ms`
			);
		}
		console.log(`SEARCH\n${lines.join('\n')}`);
		expect(lines.length).toBe(QUERIES.length + 1);
	}
);
