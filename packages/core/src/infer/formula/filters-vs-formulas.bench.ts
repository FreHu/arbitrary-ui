import { expect, test } from 'vitest';
import type { Row } from '../shape';
import { applyFilters, type ColumnFilter } from '../filters';
import type { ValueText } from '../table';
import { compileFormula, type Formula } from './compile';
import { keepRows } from './run';

// What a column filter would cost run as the formula it means: the same items kept, by the filter
// code and by the formula, over 100k items. Answers whether filters can run as formulas without the
// reader noticing. On a fast laptop, in Chromium: the range 1.4 to 1.5 ms as a filter, 2.2 ms as a
// formula; the values 1.6 ms and 1.9 to 2.1 ms. In Node about 1.7 and 1.5 times the filter, Vitest's
// module getters included. The CEL engine this replaced took 4 to 5 times the filter in Chromium.
const N = 100_000;
const names = ['Alpha', 'Beta', 'Gamma', 'Delta'];
const rows: Row[] = Array.from({ length: N }, (_, i) => ({
	key: i,
	cells: {
		price: ((i * 7919) % 10000) / 100,
		name: names[i % 4]
	}
}));

function formula(text: string): Formula {
	const f = compileFormula(text);
	if ('error' in f) throw new Error(f.error.code);
	return f;
}

const range = new Map<string, ColumnFilter>([
	['price', { kind: 'range', min: 20, max: 60 }]
]);
const values = new Map<string, ColumnFilter>([
	['name', { kind: 'values', keep: new Set(['Beta', 'Delta'] as ValueText[]) }]
]);
const rangeFormula = formula('price >= 20 && price <= 60');
const valuesFormula = formula("name in ['Beta', 'Delta']");

test(
	'filters against the formulas they mean, over 100k items',
	{ timeout: 600_000 },
	async ({ bench }) => {
		// The same items kept either way.
		expect(keepRows(rows, rangeFormula).kept.length).toBe(
			applyFilters(rows, range).length
		);
		expect(keepRows(rows, valuesFormula).kept.length).toBe(
			applyFilters(rows, values).length
		);
		const results = await bench.compare(
			bench('filter: price 20 to 60', () => {
				applyFilters(rows, range);
			}),
			bench('formula: price >= 20 && price <= 60', () => {
				keepRows(rows, rangeFormula);
			}),
			bench('filter: name is Beta or Delta', () => {
				applyFilters(rows, values);
			}),
			bench("formula: name in ['Beta', 'Delta']", () => {
				keepRows(rows, valuesFormula);
			})
		);
		expect(results).toBeTruthy();
		// Medians of plain timed runs, printed: what the comparison above measures, readable in the log.
		const median = (run: () => unknown) => {
			const times = Array.from({ length: 21 }, () => {
				const t0 = performance.now();
				run();
				return performance.now() - t0;
			}).sort((a, b) => a - b);
			return times[10].toFixed(1);
		};
		console.log(
			`range: filter ${median(() => applyFilters(rows, range))} ms, formula ${median(() => keepRows(rows, rangeFormula))} ms; values: filter ${median(() => applyFilters(rows, values))} ms, formula ${median(() => keepRows(rows, valuesFormula))} ms`
		);
	}
);
