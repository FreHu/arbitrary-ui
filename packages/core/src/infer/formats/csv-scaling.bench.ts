/**
 * Where CSV parsing time goes, at any size: the library (Papa.parse) against our part (typedRows),
 * and our part per column. ROWS repeats the huge example's orders up to that many rows; it reaches
 * the Node run only, the Chromium run stays at 100,000.
 *
 *   ROWS=1000000 NODE_OPTIONS=--max-old-space-size=12000 npx vitest bench --run --reporter=verbose packages/core/src/infer/formats/csv-scaling.bench.ts
 */
import Papa from '../../vendor/papaparse/papaparse';
import { expect, test } from 'vitest';
import { exampleText } from '../../examples-testing';
import { csvField } from './csv-field';
import { parseDelimited, typedRows } from './csv';
import { valueText } from '../table';

const base = JSON.parse(
	await exampleText('fixtures/huge-table.json')
) as Record<string, unknown>[];
const N = Number(import.meta.env.ROWS ?? 100_000);
const orders = Array.from({ length: N }, (_, i) => base[i % base.length]);
const keys = Object.keys(orders[0]);
const csv = [
	keys.join(','),
	...orders.map((r) => keys.map((k) => csvField(valueText(r[k]))).join(','))
].join('\n');
const papa = () => Papa.parse<string[]>(csv, { skipEmptyLines: 'greedy' });

test(
	`${N} rows, ${(csv.length / 1e6).toFixed(0)} MB`,
	{ timeout: 1_800_000 },
	async ({ bench }) => {
		const [head, ...body] = papa().data;
		const columns = keys.map((_, i) => body.map((r) => [r[i]]));
		const results = await bench.compare(
			bench('Papa.parse (the library)', () => {
				papa();
			}),
			bench('typedRows (ours: typing columns, building rows)', () => {
				typedRows(head, body, ',');
			}),
			bench('parseDelimited (both)', () => {
				parseDelimited(csv);
			}),
			...keys.map((k, i) =>
				bench(`typedRows, column ${k} alone`, () => {
					typedRows([head[i]], columns[i], ',');
				})
			),
			// A second of samples per bench outlasts any patience at a million rows.
			{
				time: 0,
				iterations: N > 200_000 ? 3 : 30,
				warmupIterations: 1
			}
		);
		expect(results).toBeTruthy();
	}
);
