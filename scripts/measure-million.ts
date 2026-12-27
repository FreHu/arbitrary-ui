/**
 * Measures how the core holds up as a table grows: the 100k-row example repeated to N rows (fresh ids),
 * then each step a big file goes through, timed, with the heap after it. Run at 100k and at 1M
 * to see what grows faster than the rows do.
 *
 *   node --expose-gc scripts/measure-million.ts [rows]      (default 1000000; needs `npm run examples`)
 */
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { runnerImport } from 'vite';
import { loadHugeOrders, repeatOrders } from './lib/huge-table.ts';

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
const { filterRows } = await load<
	typeof import('../packages/core/src/infer/search.ts')
>('./packages/core/src/infer/search.ts');
const { sortRows, aggregate } = await load<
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

const base = loadHugeOrders();
let text = step(`build ${N.toLocaleString('en')} rows as JSON`, () =>
	JSON.stringify(repeatOrders(base, N))
);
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
	sortRows(rows, 'customer', 'asc', {})
);
step('sort by a number column (amount)', () =>
	sortRows(rows, 'amount', 'asc', {})
);
step('total of a number column (sum)', () =>
	aggregate(rows, 'amount', 'sum', {})
);
