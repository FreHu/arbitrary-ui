import { describe, expect, it } from 'vitest';
import { closestName } from '../closest-name';
import { internalKey } from '../guards';
import { checkFormula, type CheckOptions } from './check';
import { shapeOfValues, type RecordShape } from './shapes';

const row = shapeOfValues([
	{
		status: 'paid',
		price: 4,
		qty: 2,
		name: 'Ann',
		placed: '2026-03-04',
		at: '2026-03-04T10:00:00Z',
		paid: true,
		'Unit price': 4,
		lines: [{ sku: 'A-1', qty: 2, shipped: true }]
	}
]) as RecordShape;

/** Checks a formula; gives each note's code, and the text once its fix is applied. */
function check(text: string, options?: CheckOptions) {
	return checkFormula(text, row, options).map((n) => ({
		code: n.code,
		detail: n.detail,
		fixed:
			n.fix && text.slice(0, n.fix.start) + n.fix.insert + text.slice(n.fix.end)
	}));
}

describe('checkFormula', () => {
	it('says nothing of a formula that reads fields the item has, the way they hold', () => {
		expect(check('price * qty')).toEqual([]);
		expect(
			check("sum(lines[shipped].qty) > 1 && name.lower() == 'ann'")
		).toEqual([]);
		expect(check('`Unit price` * row.qty')).toEqual([]);
	});

	it('suggests no column of the app’s own, which a formula can’t name', () => {
		expect(
			closestName('key', [internalKey('key'), internalKey('value')])
		).toBeUndefined();
	});

	it('notes a name no field has, with the closest field as the fix', () => {
		expect(check('pric * qty')).toEqual([
			{
				code: 'unknown_field',
				detail: { name: 'pric', suggestion: 'price' },
				fixed: 'price * qty'
			}
		]);
		expect(check('unit_price')[0].fixed).toBe('`Unit price`');
		expect(check('count(lines[qtty > 1])')[0].fixed).toBe(
			'count(lines[qty > 1])'
		);
		expect(check('lines[].skuu')[0].fixed).toBe('lines[].sku');
		expect(check('zebra')).toEqual([
			{ code: 'unknown_field', detail: { name: 'zebra' }, fixed: undefined }
		]);
	});

	it('notes a function written as Excel or in capitals, with ours as the fix where there is one', () => {
		expect(check('SUM(lines[].qty)')[0]).toMatchObject({
			code: 'unknown_function',
			fixed: 'sum(lines[].qty)'
		});
		expect(check('LEN(name)')[0].fixed).toBe('length(name)');
		expect(check('IF(paid, 1, 2)')[0]).toMatchObject({
			code: 'excel_function',
			detail: { write: '? :' }
		});
		expect(check('lowr(name)')[0].fixed).toBe('lower(name)');
	});

	it('reads the fields a record’s values share inside its brackets', () => {
		const keyed = shapeOfValues([
			{ checks: { '2.1': { score: 1, quote: 'a' }, '2.2': { score: 0 } } }
		]) as RecordShape;
		expect(checkFormula('sum(checks[score > 0].score)', keyed)).toEqual([]);
		expect(checkFormula('sum(checks[].scor)', keyed)[0]).toMatchObject({
			code: 'unknown_field',
			detail: { name: 'scor', suggestion: 'score' }
		});
	});

	it('notes a field of a list without [ ], fixed by adding them', () => {
		expect(check('lines.sku')).toEqual([
			{
				code: 'list_needs_brackets',
				detail: { name: 'sku' },
				fixed: 'lines[].sku'
			}
		]);
	});

	it('notes a condition that holds a number or text, not true or false', () => {
		expect(check('count(lines[qty])')).toMatchObject([
			{ code: 'not_a_condition', detail: { kind: 'number', name: 'qty' } }
		]);
		expect(check('name && paid')[0].code).toBe('not_a_condition');
		expect(check("price ? 'a' : 'b'")[0].code).toBe('not_a_condition');
		expect(check('count(lines[shipped])')).toEqual([]);
	});

	it('notes text joined to a number, fixed with string()', () => {
		expect(check("name + ' x' + qty")).toEqual([
			{
				code: 'join_text',
				detail: { kind: 'number' },
				fixed: "name + ' x' + string(qty)"
			}
		]);
	});

	it('notes a moment against a day, fixed with date()', () => {
		expect(check('at > placed')[0]).toMatchObject({
			code: 'moment_and_day',
			fixed: 'date(at) > placed'
		});
		expect(check('placed - at')[0].fixed).toBe('placed - date(at)');
	});

	it('notes arithmetic on text', () => {
		expect(check('name * 2')[0]).toMatchObject({
			code: 'wrong_kinds',
			detail: { op: '*', left: 'text' }
		});
	});

	it('notes arithmetic on a number that reads two ways, naming the value and the column', () => {
		const valuesOf = () =>
			new Map<unknown, number>([
				['188', 1],
				['28,893', 1]
			]);
		for (const formula of ['name * 2', 'name + 2', '2 - name'])
			expect(check(formula, { valuesOf })[0], formula).toMatchObject({
				code: 'wrong_kinds',
				detail: { twoWays: '28,893', field: 'name' }
			});
	});

	it('notes a text that matches a value only in case, with the value as written as the fix', () => {
		const valuesOf = (field: string) =>
			field === 'status'
				? new Map<unknown, number>([
						['paid', 312],
						['refunded', 4]
					])
				: undefined;
		expect(check("status == 'Paid'", { valuesOf })).toEqual([
			{
				code: 'case_only',
				detail: {
					field: 'status',
					written: 'Paid',
					value: 'paid',
					count: '312'
				},
				fixed: "status == 'paid'"
			}
		]);
		expect(check("status in ['paid', 'REFUNDED']", { valuesOf })[0].fixed).toBe(
			"status in ['paid', 'refunded']"
		);
		expect(check("status == 'paid'", { valuesOf })).toEqual([]);
		expect(check("status == 'lost'", { valuesOf })).toEqual([]);
	});

	it('passes on what compiling refuses, and nothing for a mistake in the text', () => {
		expect(check('round()')[0].code).toBe('arity');
		expect(check('all(lines[])')[0].code).toBe('all_needs_condition');
		expect(check('price * ')).toEqual([]);
	});
});
