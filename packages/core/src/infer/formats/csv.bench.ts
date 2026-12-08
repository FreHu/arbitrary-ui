/**
 * Times CSV parsing on 10k and 100k rows (the huge example's orders, written as CSV): each step of
 * reading a pasted or opened file, so a slow one shows by name.
 *
 *   npx vitest bench --run packages/core/src/infer/csv.bench.ts
 */
import { expect, test } from 'vitest';
import { exampleText } from '../../examples-testing';
import { csvField } from './csv-field';
import Papa from 'papaparse';
import { looksDelimited, parseDelimited, rowRanges, typedRows } from './csv';
import { valueText } from '../table';
import { parseResponse } from '../wire';

const orders = JSON.parse(
	await exampleText('fixtures/huge-table.json')
) as Record<string, unknown>[];

function toCsv(rows: Record<string, unknown>[]): string {
	const keys = Object.keys(rows[0]);
	const cell = (v: unknown) => csvField(valueText(v));
	return [
		keys.join(','),
		...rows.map((r) => keys.map((k) => cell(r[k])).join(','))
	].join('\n');
}

for (const n of [10_000, 100_000]) {
	const csv = toCsv(orders.slice(0, n));
	// As parseDelimited calls it: the delimiter given (guessed from the first megabyte), blank rows filtered after.
	const papa = () => Papa.parse<string[]>(csv, { delimiter: ',' });
	const [head, ...body] = papa().data;
	// The list separators the text holds, as parseDelimited passes them.
	const separators = [';', '|'].filter((s) => csv.includes(s));
	test(
		`${n} rows, ${(csv.length / 1e6).toFixed(1)} MB`,
		{ timeout: 600_000 },
		async ({ bench }) => {
			const results = await bench.compare(
				bench('looksDelimited (pasted text check)', () => {
					looksDelimited(csv);
				}),
				bench('parseDelimited (parse and type the columns)', () => {
					parseDelimited(csv);
				}),
				bench("Papa.parse alone (the library's part of parseDelimited)", () => {
					papa();
				}),
				bench('typedRows alone (ours: typing columns, building rows)', () => {
					typedRows(head, body, ',', { separators });
				}),
				bench('parseResponse (JSON tried first, then CSV)', () => {
					parseResponse(csv);
				}),
				bench('rowRanges (a cursor at the end of the file)', () => {
					rowRanges(csv);
				})
			);
			expect(results).toBeTruthy();
		}
	);
}
