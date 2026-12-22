import { describe, expect, it } from 'vitest';
import { evalRootFormula } from './eval-formula';

describe('evalRootFormula', () => {
	it('evaluates filter and aggregate expressions against a root array via @', () => {
		const orders = [
			{ id: 1, status: 'shipped', amount: 10, customer: 'Ada' },
			{ id: 2, status: 'pending', amount: 50, customer: 'Bob' },
			{ id: 3, status: 'shipped', amount: 25.5, customer: 'Cleo' }
		];
		expect(evalRootFormula('count(@[status == "shipped"])', orders)).toBe(2);
		expect(evalRootFormula('sum(@[status == "shipped"].amount)', orders)).toBe(
			35.5
		);
		expect(evalRootFormula('@[status == "shipped"].customer', orders)).toEqual([
			'Ada',
			'Cleo'
		]);
	});

	it('evaluates expressions against a root object with top-level keys in scope', () => {
		const shop = {
			orders: [
				{ total: 40, customer: 'Ada' },
				{ total: 120, customer: 'Bob' }
			]
		};
		expect(evalRootFormula('orders[total > 100].customer', shop)).toEqual([
			'Bob'
		]);
		expect(evalRootFormula('sum(orders[].total)', shop)).toBe(160);
		expect(() => evalRootFormula('sum(orders.total)', shop)).toThrow(
			/list_needs_brackets/
		);
	});

	it('turns typed formula values (dates, durations) into JSON data', () => {
		const row = {
			start: '2026-01-01',
			end: '2026-01-04'
		};
		expect(evalRootFormula('end - start', row)).toBe(3 * 86_400_000);
	});

	it('reports compile errors with a caret and runtime faults clearly', () => {
		expect(() => evalRootFormula('unknownFn(1)', {})).toThrow(
			/unknown_function \(unknownFn\)/
		);
		expect(() => evalRootFormula('1 +', {})).toThrow(/syntax[\s\S]*\^/);
		expect(() => evalRootFormula('1 / 0', {})).toThrow(/divide_by_zero/);
	});
});
