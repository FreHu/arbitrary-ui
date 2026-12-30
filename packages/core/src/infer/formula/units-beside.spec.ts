// Holds formulas over numbers whose unit a field beside them states, row by row.
import { describe, expect, it } from 'vitest';
import { detectShape } from '../shape';
import { checkColumns, computeColumns } from './table';

const JOBS = [
	{ value: 4, unit: 'ms', pause_seconds: 1, runs: [{ value: 5, unit: 's' }] },
	{
		value: 2,
		unit: 's',
		pause_seconds: 1,
		runs: [
			{ value: 1, unit: 's' },
			{ value: 500, unit: 'ms' }
		]
	}
];
function table(items: Record<string, unknown>[]) {
	const shape = detectShape(items);
	if (shape.kind !== 'table') throw new Error(shape.kind);
	return { ...shape, optionsFor: () => undefined };
}
function computed(formula: string, items: Record<string, unknown>[] = JOBS) {
	const { rows, columns, optionsFor } = table(items);
	const done = computeColumns(rows, columns, { x: formula }, optionsFor);
	expect(done.problems).toEqual([]);
	return {
		values: done.rows.map((r) => r.cells.x),
		options: done.types.get('x')!.options
	};
}

describe('a formula over numbers with their unit beside them', () => {
	it.each([
		['value', [4, 2000]],
		['value * 2', [8, 4000]],
		['value + pause_seconds', [1004, 3000]],
		['value > 1s', [false, true]],
		['max(value, 1s)', [1000, 2000]],
		['round(value / 2)', [2, 1000]],
		['sum(runs[].value)', [5000, 1500]],
		['max(runs[].value)', [5000, 1000]]
	])('%s counts in one unit', (formula, values) => {
		expect(computed(formula).values).toEqual(values);
	});

	it('joins no text, as no number does', () => {
		const { rows, columns, optionsFor } = table(JOBS);
		const x = "value + ' ' + unit";
		const [problem] = computeColumns(rows, columns, { x }, optionsFor).problems;
		expect(problem).toMatchObject({ failed: 2, alike: 2 });
	});

	it.each([
		["fill('{value} {unit}', row)", ['4 ms', '2 s']],
		["join([value, unit], ' ')", ['4 ms', '2 s']],
		['string(value)', ['4', '2']]
	])('%s writes them as the cells do', (formula, values) => {
		expect(computed(formula).values).toEqual(values);
	});

	it('fill() writes them so beside a formula that counts with them', () => {
		const { rows, columns, optionsFor } = table(JOBS);
		const compute = {
			twice: 'value * 2',
			said: "fill('{value} {unit}', row)"
		};
		const done = computeColumns(rows, columns, compute, optionsFor);
		expect(done.rows.map((r) => r.cells.said)).toEqual(['4 ms', '2 s']);
	});

	it('its column shows in that unit', () => {
		expect(computed('value * 2').options).toMatchObject({ sourceUnit: 'ms' });
	});

	it('numbers of one unit stay as they are', () => {
		const items = [
			{ value: 4, unit: 's' },
			{ value: 2, unit: 's' }
		];
		expect(computed('value * 2', items).values).toEqual([8, 4]);
	});

	it('a check holds each cell in its own unit, and fills an empty one in it', () => {
		const { rows, columns, optionsFor } = table([
			{ value: 4, unit: 'ms', expected_ms: 4 },
			{ value: 2, unit: 's', expected_ms: 2000 },
			{ value: 2000, unit: 's', expected_ms: 2000 },
			{ value: null, unit: 's', expected_ms: 3000 }
		]);
		const { checks, rows: out } = checkColumns(
			rows,
			columns,
			{ value: 'expected_ms' },
			optionsFor
		);
		expect([...checks.get('value')!.differ.values()]).toEqual([2]);
		expect(out[3].cells.value).toBe(3);
	});
});
