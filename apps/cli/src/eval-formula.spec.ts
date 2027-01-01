import { describe, expect, it } from 'vitest';
import { evalRootFormula, formulaValues } from './eval-formula';
import { formulaTrialOf } from '@arbitrary-ui/viewer/report';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';

/** Takes a formula's values from data as `expr --values` does. */
const valuesOf = (formula: string, value: unknown, table?: string) =>
	formulaValues(
		formulaTrialOf(formula, value, {}, {}, undefined, [], {
			table,
			every: true
		}),
		formula,
		{ table, value, auiOptions: {} }
	);

describe('formulaValues', () => {
	const rows = [
		{ id: 1, a: 10, b: 2 },
		{ id: 2, a: 5, b: 0 },
		{ id: 3, a: 9, b: 3 }
	];

	it('gives one value per item, in order, null where the formula failed, and says how many and why', () => {
		expect(valuesOf('a / b', rows)).toEqual({
			values: [5, null, 3],
			warnings: [
				'$: the formula gives null for 1 of 3 items. The first: Division by zero'
			]
		});
	});

	it('gives a list whether there is one item, none, or more than a page shows', () => {
		expect(valuesOf('a * 2', rows.slice(0, 1)).values).toEqual([20]);
		expect(valuesOf('a * 2', { orders: rows.slice(0, 1) }).values).toEqual([
			20
		]);
		expect(valuesOf('a * 2', { orders: [] }).values).toEqual([]);
		const many = Array.from({ length: 3000 }, (_, i) => ({ a: i }));
		expect(valuesOf('a * 2', many).values).toHaveLength(3000);
	});

	it('takes several tables only with one named, an inner one’s items in order', () => {
		const two = { a: [{ k: 1 }], b: [{ k: 2 }, { k: 3 }] };
		expect(() => valuesOf('k', two)).toThrow(
			'expr: the data has several tables ($.a, $.b). Pick one with --table.'
		);
		expect(valuesOf('k', two, '$.b').values).toEqual([2, 3]);
		expect(() => valuesOf('k', two, '$.c')).toThrow('did you mean $.a?');
		const orders = [
			{ id: 1, lines: [{ q: 1, d: 5 }] },
			{ id: 2, lines: [{ q: 2 }, { q: 3 }] }
		];
		expect(valuesOf('q * 2', orders, '$[].lines').values).toEqual([2, 4, 6]);
		// Only the first order's line has it: a field all the same.
		expect(valuesOf('d', orders, '$[].lines').values).toEqual([5, null, null]);
	});

	it('names every table it takes: records keyed by name, a markdown file’s blocks by theirs', () => {
		const users = {
			users: { ann: { age: 30 }, bob: { age: 41 }, cy: { age: 25 } }
		};
		expect(() => valuesOf('age', users, '$.user')).toThrow(
			'--table: no table at $.user (did you mean $.users?). Tables in the data: $.users.'
		);
		const log = parseResponse(
			'# Log\n\n```csv #sales\nage,city\n30,Oslo\n```\n',
			'log.md'
		).value;
		expect(() => valuesOf('age', log, '$.blocks.sale')).toThrow(
			'Tables in the data: $.blocks.sales.'
		);
	});

	it('refuses a mistake, a column that isn’t there and data without a table', () => {
		expect(() => valuesOf('a +', rows)).toThrow(/missing here[\s\S]*\n {5}\^/);
		expect(() => valuesOf('aa * 2', rows)).toThrow(
			'expr: no column "aa" (did you mean "a"?) at $.'
		);
		expect(() => valuesOf('a', { a: 1 })).toThrow('with --root');
	});
});

describe('the time zone of a formula’s days', () => {
	const sold = [
		{ at: '2026-12-31T20:00:00Z', price: 5 },
		{ at: '2026-06-01T08:00:00Z', price: 7 }
	];

	it('is said with the values of every item, where they depend on it', () => {
		const given = (formula: string) =>
			formulaValues(
				formulaTrialOf(
					formula,
					sold,
					{},
					{ timeZone: 'Asia/Tokyo' },
					undefined,
					[],
					{ every: true }
				),
				formula,
				{ value: sold, auiOptions: {} }
			);
		expect(given('year(at)')).toEqual({
			values: [2027, 2026],
			warnings: ['$: the values take days in the time zone Asia/Tokyo.']
		});
		expect(given('price * 2').warnings).toEqual([]);
	});

	it('is told of a formula over the whole document', () => {
		let told = 0;
		const tell = () => told++;
		evalRootFormula('sum(@[].price)', sold, 'Asia/Tokyo', tell);
		expect(told).toBe(0);
		expect(evalRootFormula('year(@[0].at)', sold, 'Asia/Tokyo', tell)).toBe(
			2027
		);
		expect(told).toBe(1);
	});
});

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
			/“unknownFn” \(unknown_function\)/
		);
		expect(() => evalRootFormula('1 +', {})).toThrow(/syntax[\s\S]*\^/);
		expect(() => evalRootFormula('1 / 0', {})).toThrow(/divide_by_zero/);
	});

	it('refuses a name the document has no field of, with the closest one', () => {
		expect(() =>
			evalRootFormula('count(peeple)', { people: [{ id: 1 }] })
		).toThrow('expr: no field "peeple" (did you mean "people"?) at $.');
		expect(() => evalRootFormula('id', [{ id: 1 }])).toThrow(
			'read its items through @, as in @[].id.'
		);
	});
});
