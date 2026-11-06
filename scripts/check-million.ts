/**
 * How the core holds up as a table grows: the 100k-row example repeated to N rows (fresh ids),
 * then each step a big file goes through, timed, with the heap after it. Run at 100k and at 1M
 * to see what grows faster than the rows do.
 *
 *   node --expose-gc scripts/check-million.ts [rows]      (default 1000000; needs `npm run examples`)
 */
import { readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { runnerImport } from 'vite';

const N = Number(process.argv[2] ?? 1_000_000);
const load = async <T>(path: string) =>
	(
		await runnerImport<T>(path, {
			configFile: false,
			plugins: [svelte({ compilerOptions: { runes: true } })]
		})
	).module;
const { parseResponse } = await load<
	typeof import('../packages/core/src/infer/wire.ts')
>('./packages/core/src/infer/wire.ts');
const { detectShape } = await load<
	typeof import('../packages/core/src/infer/shape.ts')
>('./packages/core/src/infer/shape.ts');
const { filterRows, sortRows, aggregate } = await load<
	typeof import('../packages/core/src/infer/table.ts')
>('./packages/core/src/infer/table.ts');

const gc = (globalThis as { gc?: () => void }).gc;
const heapMb = () => {
	gc?.();
	return Math.round(process.memoryUsage().heapUsed / 1e6);
};
function step<T>(name: string, run: () => T): T {
	const t = performance.now();
	const out = run();
	const ms = Math.round(performance.now() - t);
	console.log(
		`${name.padEnd(38)} ${String(ms).padStart(7)} ms   heap ${heapMb()} MB`
	);
	return out;
}

const base = JSON.parse(
	readFileSync('packages/examples/src/01-tables/07-huge-table.json', 'utf8')
) as Record<string, unknown>[];
let text = step(`build ${N.toLocaleString('en')} rows as JSON`, () => {
	const rows = Array.from({ length: N }, (_, i) => ({
		...base[i % base.length],
		id: 100_000 + i,
		orderNumber: `ORD-${String(i).padStart(9, '0')}`
	}));
	return JSON.stringify(rows);
});
console.log(`text: ${Math.round(text.length / 1e6)} MB`);

const parsed = step('parseResponse (JSON.parse and framing)', () =>
	parseResponse(text)
);
text = '';
const shape = step('detectShape', () => detectShape(parsed.value));
if (shape.kind !== 'table') throw new Error(`not a table: ${shape.kind}`);
const { rows, columns } = shape;
console.log(
	`${rows.length.toLocaleString('en')} rows × ${columns.length} columns`
);

step(
	'search, first keystroke (builds index)',
	() => filterRows(rows, columns, 'vienna').length
);
step(
	'search, next keystroke',
	() => filterRows(rows, columns, 'vienna ship').length
);
step('sort by a text column (customer)', () =>
	sortRows(rows, 'customer', 'asc')
);
step('sort by a number column (amount)', () => sortRows(rows, 'amount', 'asc'));
step('total of a number column (sum)', () => aggregate(rows, 'amount', 'sum'));
