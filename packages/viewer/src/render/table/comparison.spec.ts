import {
	columnKey,
	isComparedColumn,
	pivotShape,
	type Row
} from '@arbitrary-ui/core/infer/shape';
import { describe, expect, it } from 'vitest';
import { parseAui, type ExpectedChanges } from '@arbitrary-ui/core/infer/aui';
import { ExpectedPlaces } from '@arbitrary-ui/core/infer/expected-places';
import { listKeys } from '@arbitrary-ui/core/infer/list-keys';
import { compareRules } from '@arbitrary-ui/core/infer/compare';
import { comparisonOf } from '@arbitrary-ui/core/infer/patch';
import { diffRows } from '@arbitrary-ui/core/infer/diff';
import {
	diffComparison,
	fieldsAlwaysDiffering,
	flaggedCount,
	pivotComparison,
	pivotDiffs,
	segmentsOf,
	signedChange
} from './comparison';

const [DEV, STAGING, PROD] = ['dev', 'staging', 'prod'].map(columnKey);
const row = (key: string, cells: Record<string, unknown>): Row => ({
	key,
	cells
});

describe('pivotDiffs', () => {
	it('a translation pivot flags the languages lacking a key', () => {
		const diffs = pivotDiffs(
			[
				row('hello', { dev: 'Hi', staging: 'Ahoj' }),
				row('bye', {
					dev: 'Bye',
					staging: 'Čau',
					prod: 'x'
				})
			],
			[DEV, STAGING, PROD],
			'missing'
		);
		expect([...diffs.get('hello')!]).toEqual(['prod']);
		expect(diffs.get('bye')!.size).toBe(0);
		expect(flaggedCount(diffs)).toBe(1);
	});

	it('an environments pivot flags the value that disagrees with the rest', () => {
		const diffs = pivotDiffs(
			[
				row('timeout', {
					dev: 30,
					staging: 30,
					prod: 60
				}),
				row('retries', {
					dev: 3,
					staging: 3,
					prod: 3
				})
			],
			[DEV, STAGING, PROD],
			'differs'
		);
		expect([...diffs.get('timeout')!]).toEqual(['prod']);
		expect(flaggedCount(diffs)).toBe(1);
	});
});

describe('signedChange', () => {
	const format = (n: number) => `€${n.toFixed(2)}`;
	it('says how far a number moved, with its sign', () => {
		expect(signedChange(10, 12.5, format)).toEqual({
			text: '+€2.50',
			up: true
		});
		expect(signedChange(10, 7, format)).toEqual({ text: '−€3.00', up: false });
	});
	it('says nothing when it did not move or is not a number', () => {
		expect(signedChange(5, 5, format)).toBeUndefined();
		expect(signedChange('5', 6, format)).toBeUndefined();
	});
});

describe('fieldsAlwaysDiffering', () => {
	const stamps = ['2024-01-01T10:00:00Z', '2024-02-02T11:00:00Z'] as const;
	const places = ['a', 'b', 'c'].map(() => ({
		field: 'synced',
		differs: true,
		values: stamps
	}));

	it('lists a field that differs everywhere and looks like a moment', () => {
		const found = fieldsAlwaysDiffering(places, { fieldRule: () => undefined });
		expect(found.map((f) => f.field)).toEqual(['synced']);
	});

	it('leaves out a field that already has a rule', () => {
		expect(fieldsAlwaysDiffering(places, { fieldRule: () => false })).toEqual(
			[]
		);
	});
});

describe('segmentsOf', () => {
	it('gives the line its segments entry', () => {
		expect(segmentsOf(new Map([['a.b', ['a', 'b']]]), 'a.b')).toEqual([
			'a',
			'b'
		]);
	});

	it('falls back to the key alone, without segments or without an entry', () => {
		expect(segmentsOf(undefined, 'x')).toEqual(['x']);
		expect(segmentsOf(new Map(), 'x')).toEqual(['x']);
	});
});

/** Builds the rules of a comparison on `$` from aui options, its sides `sides` levels down. */
const rulesOf = (h: unknown, sides: 1 | 2) => {
	const parsed = parseAui(JSON.stringify(h));
	expect(parsed.errors).toEqual([]);
	return compareRules(parsed.auiOptions, [], parsed.auiOptions.$, sides);
};

describe('diffComparison', () => {
	const oct = [
		{ id: 'E1', name: 'Ana', salary: 100, price: 1 },
		{ id: 'E2', name: 'Bo', salary: 200, price: 2 },
		{ id: 'E3', name: 'Cy', salary: 300, price: 3 }
	];
	const nov = [
		{ id: 'E1', name: 'Ann', salary: 100, price: 1.004 },
		{ id: 'E2', name: 'Bo', salary: 210, price: 2 },
		{ id: 'E4', name: 'Di', salary: 400, price: 4 }
	];
	const expected = {
		E2: { salary: { from: 200, to: 210, note: 'Raise' } }
	};
	const NAME = columnKey('name');
	const SALARY = columnKey('salary');
	const PRICE = columnKey('price');
	const c = diffComparison(
		diffRows(
			oct,
			nov,
			'id',
			rulesOf({ price: { compare: { tolerance: 0.01 } } }, 2),
			expected
		),
		expected
	);

	it('gives a changed cell what it held before, and the item as the first file has it', () => {
		expect(c.changed('E1', NAME)).toBe(true);
		expect(c.changed('E1', SALARY)).toBe(false);
		expect(c.before('E1')).toEqual({ name: 'Ana' });
		expect(c.firstItem('E1')).toEqual(oct[0]);
	});

	it('gives an expected change its note, and its value from before', () => {
		expect(c.expected('E2', SALARY)).toEqual({ note: 'Raise' });
		expect(c.expected('E1', NAME)).toBeUndefined();
		expect(c.before('E2')).toEqual({ salary: 200 });
	});

	it('gives a cell a rule let pass the value it differs from, and counts its items', () => {
		expect(c.passed('E1', PRICE)).toEqual({ other: 1 });
		expect(c.passed('E1', NAME)).toBeUndefined();
		expect(c.changed('E1', PRICE)).toBe(false);
		expect(c.passedCount).toBe(1);
	});

	it('says which side alone holds an item', () => {
		expect(c.onlyIn('E3')).toBe('before');
		expect(c.onlyIn('E4')).toBe('after');
		expect(c.onlyIn('E1')).toBeUndefined();
		expect(c.firstItem('E3')).toBeUndefined();
	});

	it('compares every item of a diff, and lists an expected change that did not happen', () => {
		expect(c.isCompared('E1')).toBe(true);
		const missed = diffComparison(
			diffRows(oct, oct, 'id', undefined, expected),
			expected
		);
		expect(missed.missed).toMatchObject([{ key: 'E2', field: 'salary' }]);
	});

	it('withBefore adds computed cells and leaves the original as it was', () => {
		const more = c.withBefore(new Map([['E1', { total: 5 }]]));
		expect(more.before('E1')).toEqual({ name: 'Ana', total: 5 });
		expect(more.changed('E1', columnKey('total'))).toBe(true);
		expect(c.before('E1')).toEqual({ name: 'Ana' });
		expect(more.passed('E1', PRICE)).toEqual({ other: 1 });
	});
});

describe('pivotComparison', () => {
	const value = {
		before: { timeout: 30, host: 'a.example', secret: 'x', rate: 1 },
		after: { timeout: 60, host: 'A.EXAMPLE', secret: 'y', rate: 1 }
	};
	const rules = rulesOf(
		{
			'$.*.host': { compare: { ignoreCase: true } },
			'$.*.secret': { compare: false }
		},
		1
	);
	const shape = pivotShape(value, 'differs', rules);
	if (shape.kind !== 'table') throw new Error('not a table');
	const sides = shape.columns.filter(isComparedColumn);
	const [BEFORE, AFTER] = sides;
	const keyOf = (field: string) =>
		shape.rows.find((r) => segmentsOf(shape.segments, r.key).at(-1) === field)!
			.key;
	const build = (expected?: ExpectedChanges) =>
		pivotComparison({
			rows: shape.rows,
			sides,
			kind: 'differs',
			segments: shape.segments,
			rules,
			expected:
				expected
				&& new ExpectedPlaces(
					expected,
					[value.before, value.after],
					rules,
					listKeys(() => [[value.before, value.after]], rules)
				)
		});

	it('leaves out a line its rules don’t compare, and its differences with it', () => {
		const c = build();
		expect(c.isCompared(keyOf('secret'))).toBe(false);
		expect(c.isCompared(keyOf('timeout'))).toBe(true);
		const diffs = pivotDiffs(shape.rows, sides, 'differs', c);
		expect(diffs.get(keyOf('secret'))!.size).toBe(0);
		expect(diffs.get(keyOf('timeout'))!.size).toBe(2);
		expect(diffs.get(keyOf('host'))!.size).toBe(0);
	});

	it('tells values apart under the line’s rule', () => {
		const same = build().sameAt(keyOf('host'))!;
		expect(same('a.example', 'A.EXAMPLE')).toBe(true);
		expect(same('a.example', 'b.example')).toBe(false);
	});

	it('gives each cell a rule let pass the other side’s value', () => {
		const c = build();
		expect(c.passed(keyOf('host'), BEFORE)).toEqual({ other: 'A.EXAMPLE' });
		expect(c.passed(keyOf('host'), AFTER)).toEqual({ other: 'a.example' });
		expect(c.passed(keyOf('timeout'), BEFORE)).toBeUndefined();
		expect(c.passedCount).toBe(1);
	});

	it('marks an expected change met on both sides, and lists one missed', () => {
		const c = build({
			$: {
				timeout: { from: 30, to: 60, note: 'Slower backend' },
				rate: { from: 1, to: 2 }
			}
		});
		expect(c.expected(keyOf('timeout'), BEFORE)).toEqual({
			note: 'Slower backend'
		});
		expect(c.expected(keyOf('timeout'), AFTER)).toEqual({
			note: 'Slower backend'
		});
		expect(c.missed).toMatchObject([{ field: 'rate', now: 1 }]);
	});

	it('without rules compares every line and leaves values as written', () => {
		const c = pivotComparison({ rows: shape.rows, sides, kind: 'differs' });
		expect(c.isCompared(keyOf('secret'))).toBe(true);
		expect(c.sameAt(keyOf('host'))).toBeUndefined();
		expect(c.passedCount).toBe(0);
		expect(c.before(keyOf('timeout'))).toBeUndefined();
	});
});

/** Lists the lines the page counts as different between two objects, under the options of a comparison. */
function linesDiffering(before: unknown, after: unknown, options: unknown) {
	const value = { before, after };
	const rules = rulesOf(options, 1);
	const shape = pivotShape(value, 'differs', rules);
	if (shape.kind !== 'table') throw new Error('not a table');
	const sides = shape.columns.filter(isComparedColumn);
	const says = pivotComparison({ ...shape, sides, kind: 'differs', rules });
	return [...pivotDiffs(shape.rows, sides, 'differs', says)]
		.filter(([, cells]) => cells.size)
		.map(([key]) => String(key));
}

/** Lists the places the command line names as different, under the same options. */
const listedBy = (before: unknown, after: unknown, options: unknown) =>
	comparisonOf(
		{ before, after },
		parseAui(JSON.stringify(options)).auiOptions
	)!.changes.map((c) => c.label.join('.'));

describe('a rule on what only one side has, on the page and the command line', () => {
	const line = (sku: string, price: number) => ({ sku, price });
	const old = { lines: [line('A', 1), line('B', 2)] };

	it('a place means an item of the first file, not one added there', () => {
		const rule = { '$.*.lines[0]': { compare: false } };
		const now = { lines: [line('NEW', 500), line('A', 7), line('B', 2)] };
		expect(linesDiffering(old, now, rule)).toEqual([
			'lines.NEW.sku',
			'lines.NEW.price'
		]);
		expect(listedBy(old, now, rule)).toEqual(['lines.NEW']);
		expect(linesDiffering(now, old, rule)).toEqual(['lines.A.price']);
		expect(listedBy(now, old, rule)).toEqual(['lines.A.price']);
	});

	it.each([
		['a field', { a: 1 }, { a: 1, at: 'x' }, { '$.*.at': { compare: false } }],
		[
			'an item, by its key',
			old,
			{ lines: [...old.lines, line('C', 3)] },
			{ '$.*.lines.C': { compare: false } }
		],
		[
			'all of an item’s fields',
			old,
			{ lines: [line('A', 1)] },
			{
				'$.*.lines[].sku': { compare: false },
				'$.*.lines[].price': { compare: false }
			}
		],
		[
			'a list inside an item',
			{ orders: [{ id: 1, notes: [{ text: 'a' }] }] },
			{ orders: [{ id: 1, notes: [{ text: 'a' }, { text: 'b' }] }] },
			{ '$.*.orders[].notes[]': { compare: false } }
		]
	])(
		'%s it leaves out is no difference, whichever side has it',
		(_, a, b, rule) => {
			for (const [x, y] of [
				[a, b],
				[b, a]
			]) {
				expect(linesDiffering(x, y, rule)).toEqual([]);
				expect(listedBy(x, y, rule)).toEqual([]);
				expect(linesDiffering(x, y, {})).not.toEqual([]);
				expect(listedBy(x, y, {})).not.toEqual([]);
			}
		}
	);
});

describe('what a comparison says of data that is the same', () => {
	const diffOf = (a: Cells[], b: Cells[], options: unknown = {}) =>
		diffComparison(diffRows(a, b, undefined, rulesOf(options, 2))).alike;
	type Cells = Record<string, unknown>;

	it('two lists are alike in any order, and not where a rule let something pass', () => {
		const [x, y] = [
			{ id: 1, n: 1 },
			{ id: 2, n: 2 }
		];
		expect(diffOf([x, y], [y, x])).toBe(true);
		expect(diffOf([x], [{ ...x, n: 3 }])).toBe(false);
		expect(diffOf([x], [{ ...x, n: 3 }], { n: { compare: false } })).toBe(
			false
		);
		expect(
			diffOf([x], [{ ...x, n: 3 }], { n: { compare: { tolerance: 5 } } })
		).toBe(false);
	});

	it('lines that read the same but aren’t are counted, those a rule leaves out aren’t', () => {
		const value = { a: { n: 1, m: 1, z: null }, b: { n: '1', m: '1', z: '' } };
		const countOf = (options: unknown) => {
			const rules = rulesOf(options, 1);
			const shape = pivotShape(value, 'differs', rules);
			if (shape.kind !== 'table') throw new Error('not a table');
			const sides = shape.columns.filter(isComparedColumn);
			return pivotComparison({ ...shape, sides, kind: 'differs', rules })
				.sameText;
		};
		expect(countOf({})).toBe(3);
		expect(countOf({ '$.*.n': { compare: false } })).toBe(2);
	});
});
