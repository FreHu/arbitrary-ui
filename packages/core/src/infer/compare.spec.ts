import { describe, expect, it } from 'vitest';
import {
	compareRules,
	differingCells,
	sameUnder,
	unmatchedRules
} from './compare';
import { writtenPair } from './values/written-digits';
import { parseJson } from './json';
import { diffRows } from './diff';
import { parseAui, toleranceFromText, type AuiOptions } from './aui';
import { pivotShape } from './shape';
import { combineFiles } from '../input/combine';

const auiOptions = (h: unknown): AuiOptions => {
	const parsed = parseAui(JSON.stringify(h));
	expect(parsed.errors).toEqual([]);
	return parsed.auiOptions;
};
/** Builds the rules of a comparison on `$` whose sides are one level down, as files opened together. */
const rulesOf = (h: unknown, sides: 1 | 2 = 1) => {
	const hs = auiOptions(h);
	return compareRules(hs, [], hs.$, sides)!;
};

describe('compare options', () => {
	it('parse false and each option of its type, and refuse anything else', () => {
		expect(parseAui('{"a": {"compare": false}}').auiOptions.a.compare).toBe(
			false
		);
		expect(
			parseAui(
				'{"$": {"compare": {"tolerance": 0.01, "ignoreCase": true, "trim": true, "unordered": true, "by": "sku"}}}'
			).auiOptions.$.compare
		).toEqual({
			tolerance: 0.01,
			ignoreCase: true,
			trim: true,
			unordered: true,
			by: 'sku'
		});
		for (const bad of [
			'true',
			'{"tolerance": -1}',
			'{"tolerance": "1"}',
			'{"tolerance": "-1%"}',
			'{"relative": 0.01}',
			'{"ignoreCase": "yes"}',
			'{"by": ""}',
			'{"sloppy": true}'
		])
			expect(parseAui(`{"$": {"compare": ${bad}}}`).errors, bad).toHaveLength(
				1
			);
	});

	it('without any, there are no rules: values compare as written, whatever the order of keys', () => {
		const hs = auiOptions({
			$: { view: 'pivot' },
			amount: { label: 'Amount' }
		});
		expect(compareRules(hs, [], hs.$, 1)).toBeUndefined();
		expect(sameUnder({ a: 1, b: 2 }, { b: 2, a: 1 }, undefined)).toBe(true);
		expect(sameUnder({ a: 1, b: 2 }, { b: 2, a: 2 }, undefined)).toBe(false);
		expect(sameUnder({ a: 1 }, { b: 1 }, undefined)).toBe(false);
	});
});

describe('sameUnder', () => {
	it('leaves out a field not compared, by its name at any depth or by path', () => {
		const rules = rulesOf({
			$: { compare: {} },
			requestId: { compare: false },
			'$.*.meta': { compare: false }
		});
		expect(rules(['requestId']).compared).toBe(false);
		expect(rules(['data', 'requestId']).compared).toBe(false);
		expect(rules(['meta', 'timestamp']).compared).toBe(false);
		expect(rules(['data']).compared).toBe(true);
		expect(
			sameUnder(
				{
					requestId: 'a',
					meta: { at: 1 },
					total: 3
				},
				{
					requestId: 'b',
					meta: { at: 2 },
					total: 3
				},
				rules
			)
		).toBe(true);
		expect(
			sameUnder(
				{ requestId: 'a', total: 3 },
				{ requestId: 'b', total: 4 },
				rules
			)
		).toBe(false);
	});

	it('lets numbers within the tolerance pass, a difference or a share of the larger', () => {
		const abs = rulesOf({ $: { compare: { tolerance: 0.01 } } });
		expect(sameUnder(10, 10.001, abs)).toBe(true);
		expect(sameUnder(10, 10.01, abs)).toBe(true);
		expect(sameUnder(10, 10.02, abs)).toBe(false);
		expect(sameUnder(10, '10.001', abs)).toBe(false);
		expect(
			parseAui('{"$": {"compare": {"tolerance": "1 %"}}}').auiOptions.$.compare
		).toEqual({ tolerance: '1%' });
		const rel = rulesOf({ $: { compare: { tolerance: '1%' } } });
		expect(sameUnder(1000, 1009, rel)).toBe(true);
		expect(sameUnder(1, 1.02, rel)).toBe(false);
	});
	it('applies the tolerance to integers past 2^53 by their exact difference', () => {
		const abs = rulesOf({ $: { compare: { tolerance: 5 } } });
		expect(sameUnder(12345678901234567890n, 12345678901234567893n, abs)).toBe(
			true
		);
		expect(sameUnder(12345678901234567890n, 12345678901234567896n, abs)).toBe(
			false
		);
		const none = rulesOf({ $: { compare: { ignoreCase: true } } });
		expect(sameUnder(12345678901234567890n, 12345678901234567891n, none)).toBe(
			false
		);
		const rel = rulesOf({ $: { compare: { tolerance: '1%' } } });
		expect(sameUnder(10000000000000000000n, 10050000000000000000n, rel)).toBe(
			true
		);
	});
	it('reads a tolerance typed as the reader writes numbers', () => {
		expect(toleranceFromText('0,01')).toBe(0.01);
		expect(toleranceFromText(' 1 % ')).toBe('1%');
		expect(toleranceFromText('0.5%')).toBe('0.5%');
		expect(toleranceFromText('')).toBeUndefined();
		expect(toleranceFromText('-1')).toBeUndefined();
		expect(toleranceFromText('abc')).toBeUndefined();
	});

	it('compares text without case or the spaces at its ends where asked', () => {
		const rules = rulesOf({
			$: { compare: { trim: true } },
			status: { compare: { ignoreCase: true } }
		});
		expect(
			sameUnder({ status: 'Shipped' }, { status: 'SHIPPED ' }, rules)
		).toBe(true);
		expect(sameUnder({ city: 'Brno' }, { city: 'BRNO' }, rules)).toBe(false);
		expect(sameUnder({ city: 'Brno' }, { city: ' Brno\n' }, rules)).toBe(true);
		expect(
			sameUnder(
				'Straße',
				'STRASSE',
				rulesOf({ $: { compare: { ignoreCase: true } } })
			)
		).toBe(true);
	});

	it('compares a list as a set where asked: by value, or by the field its items have', () => {
		const rules = rulesOf({
			$: { compare: {} },
			tags: { compare: { unordered: true } },
			lines: { compare: { by: 'sku' } }
		});
		expect(
			sameUnder({ tags: ['a', 'b', 'b'] }, { tags: ['b', 'a', 'b'] }, rules)
		).toBe(true);
		expect(
			sameUnder({ tags: ['a', 'b', 'b'] }, { tags: ['b', 'a', 'a'] }, rules)
		).toBe(false);
		expect(sameUnder({ other: [1, 2] }, { other: [2, 1] }, rules)).toBe(false);
		expect(
			sameUnder(
				{
					lines: [
						{ sku: 'A', n: 1 },
						{ sku: 'B', n: 2 }
					]
				},
				{
					lines: [
						{ sku: 'B', n: 2 },
						{ sku: 'A', n: 1 }
					]
				},
				rules
			)
		).toBe(true);
		expect(
			sameUnder(
				{
					lines: [
						{ sku: 'A', n: 1 },
						{ sku: 'B', n: 2 }
					]
				},
				{
					lines: [
						{ sku: 'B', n: 1 },
						{ sku: 'A', n: 2 }
					]
				},
				rules
			)
		).toBe(false);
	});

	it('loose, as a pivot compares, a number and its text agree', () => {
		const rules = rulesOf({ $: { compare: { trim: true } } });
		expect(sameUnder(1, '1', rules, { loose: true })).toBe(true);
		expect(sameUnder(1, '1', rules)).toBe(false);
	});

	it('a number and its text inside a list differ, with rules and without', () => {
		for (const rules of [
			undefined,
			rulesOf({ $: { compare: { trim: true } } })
		])
			expect(sameUnder([1], ['1'], rules, { loose: true })).toBe(false);
		const anyOrder = rulesOf({ $: { compare: { unordered: true } } });
		expect(sameUnder([2, 1], ['1', 2], anyOrder, { loose: true })).toBe(false);
		expect(sameUnder([2, 1], [1, 2], anyOrder, { loose: true })).toBe(true);
	});
});

describe('every kind of comparison follows the rules', () => {
	const before = {
		requestId: 'r-1',
		status: 'shipped',
		total: 10,
		warehouses: ['PRG', 'BRQ'],
		lines: [
			{ item: 'Pen', qty: 1 },
			{ item: 'Ink', qty: 2 }
		]
	};
	const after = {
		requestId: 'r-2',
		status: 'Shipped',
		total: 10.001,
		warehouses: ['BRQ', 'PRG'],
		lines: [
			{ item: 'Ink', qty: 2 },
			{ item: 'Pen', qty: 3 }
		]
	};
	const h = {
		$: { view: 'pivot', compare: { tolerance: 0.01 } },
		requestId: { compare: false },
		status: { compare: { ignoreCase: true } },
		warehouses: { compare: { unordered: true } },
		lines: { compare: { unordered: true } }
	};

	it('a pivot flags only the row the rules leave', () => {
		const rules = rulesOf(h);
		const shape = pivotShape({ before, after }, 'differs', rules);
		if (shape.kind !== 'table') throw new Error(shape.kind);
		const flagged = shape.rows
			.filter(
				(r) =>
					differingCells(r, ['before', 'after'], (a, b) =>
						sameUnder(a, b, rules, {
							path: shape.placed!.get(String(r.key)),
							loose: true
						})
					).size
			)
			.map((r) => r.key);
		// The lines line up by their item, which each has: Ink with Ink, Pen with Pen.
		expect(flagged).toEqual(['lines.Pen.qty']);
	});

	it('a diff of two lists leaves a column out and lets a price within the tolerance pass', () => {
		const rules = rulesOf(
			{
				$: { view: 'diff', compare: { tolerance: 0.01, by: 'sku' } },
				syncedAt: { compare: false }
			},
			2
		);
		const d = diffRows(
			[
				{
					sku: 'A',
					price: 1,
					syncedAt: 1,
					name: 'x'
				},
				{
					sku: 'B',
					price: 2,
					syncedAt: 1,
					name: 'y'
				}
			],
			[
				{
					sku: 'B',
					price: 2.001,
					syncedAt: 2,
					name: 'y'
				},
				{
					sku: 'A',
					price: 1,
					syncedAt: 2,
					name: 'z'
				}
			],
			undefined,
			rules
		);
		expect(d.key).toBe('sku');
		expect(d.notCompared).toEqual(['syncedAt']);
		expect(d.rows.map((r) => [r.key, r.status, r.changed])).toEqual([
			['B', 'same', []],
			['A', 'changed', ['name']]
		]);
	});

	it('an aui file opened with the files is the comparison’s, the view added', () => {
		const c = combineFiles([
			{ name: 'r.before.json', text: JSON.stringify(before) },
			{ name: 'r.after.json', text: JSON.stringify(after) },
			{
				name: 'r.aui.json',
				text: '{\n\t// leave out\n\t"requestId": { "compare": false }\n}\n'
			}
		]);
		expect(c.sources).toHaveLength(2);
		expect(c.auiText).toContain('// leave out');
		expect(parseAui(c.auiText!).auiOptions).toEqual({
			requestId: { compare: false },
			$: { view: 'pivot' }
		});
	});
});

describe('unmatchedRules', () => {
	const first = { requestId: 'a', lines: [{ sku: 'A', price: 10 }] };
	const second = { requestId: 'b', lines: [{ sku: 'A', price: 10.001 }] };

	it('names a path written from a file’s top, and the path from the comparison that matches', () => {
		const o = auiOptions({
			$: { compare: { trim: true } },
			requestId: { compare: false },
			'$.requestId': { compare: false },
			'$.lines[*].price': { compare: { tolerance: 0.01 } },
			'$.*.lines': { compare: { by: 'sku' } },
			'$.*.nowhere': { compare: false },
			'$.total': { label: 'Total' }
		});
		expect(unmatchedRules(o, [], [first, second], 1)).toEqual([
			{ key: '$.requestId', hint: '$.*.requestId' },
			{ key: '$.lines[*].price', hint: '$.*.lines[*].price' },
			{ key: '$.*.nowhere' }
		]);
	});

	it('reads a diff’s rows two levels below it, and its own path as the comparison', () => {
		const o = auiOptions({
			'$.rows': { view: 'diff', compare: { trim: true } },
			'$.rows.*[].price': { compare: { tolerance: 0.01 } },
			'$.price': { compare: { tolerance: 0.01 } }
		});
		expect(unmatchedRules(o, ['rows'], first.lines, 2)).toEqual([
			{ key: '$.price', hint: '$.rows.*[].price' }
		]);
	});

	it('names a place only the second file has', () => {
		const o = auiOptions({
			'$.*.lines[0]': { compare: false },
			'$.*.lines[1]': { compare: false }
		});
		const longer = { lines: [...first.lines, { sku: 'B', price: 1 }] };
		expect(unmatchedRules(o, [], [first, longer], 1)).toEqual([
			{ key: '$.*.lines[1]' }
		]);
		expect(unmatchedRules(o, [], [longer, first], 1)).toEqual([]);
	});

	it('leaves alone a rule of another comparison in the same document', () => {
		const o = auiOptions({
			'$.rows.*[].price': { compare: { tolerance: 0.01 } },
			'$.rows.*[].gone': { compare: false },
			'$.other.*.amount': { compare: { tolerance: 1 } }
		});
		expect(unmatchedRules(o, ['rows'], first.lines, 2)).toEqual([
			{ key: '$.rows.*[].gone' }
		]);
	});
});

describe('long decimals that differ past the 17th digit', () => {
	const A = '0.12345678901234567890001';
	const B = '0.12345678901234567890002';
	const sides = parseJson(
		`{"before": {"v": ${A}, "same": ${A}}, "after": {"v": ${B}, "same": ${A}}}`
	) as Record<string, Record<string, unknown>>;
	const flagged = (same?: Parameters<typeof differingCells>[2]) => {
		const shape = pivotShape(sides, 'differs');
		if (shape.kind !== 'table') throw new Error(shape.kind);
		return shape.rows
			.filter((r) => differingCells(r, ['before', 'after'], same).size)
			.map((r) => r.key);
	};

	it('a pivot flags them, with rules and without', () => {
		expect(flagged()).toEqual(['v']);
		const rules = rulesOf({ $: { view: 'pivot', compare: { trim: true } } });
		expect(
			flagged((a, b, w) => sameUnder(a, b, rules, { loose: true, written: w }))
		).toEqual(['v']);
	});

	it('a tolerance lets them pass by their written difference', () => {
		const { before, after } = sides;
		const under = (tolerance: number) =>
			sameUnder(before.v, after.v, rulesOf({ $: { compare: { tolerance } } }), {
				path: ['v'],
				written: writtenPair(before, 'v', after)
			});
		expect(under(1e-24)).toBe(false);
		expect(under(1e-22)).toBe(true);
	});

	it('a diff of two lists finds the changed cell', () => {
		const rows = parseJson(
			`[[{"id": 1, "v": ${A}}], [{"id": 1, "v": ${B}}]]`
		) as Record<string, unknown>[][];
		expect(diffRows(rows[0], rows[1], 'id').rows[0].changed).toEqual(['v']);
	});
});
