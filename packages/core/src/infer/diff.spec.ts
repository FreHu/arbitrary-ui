import { describe, expect, it } from 'vitest';
import { diffRows, keyCandidates, rowLists } from './diff';
import { compareRules } from './compare';
import { parseAui } from './aui';

const before = [
	{
		sku: 'A-1',
		name: 'Lamp',
		price: 20,
		stock: 5
	},
	{
		sku: 'B-2',
		name: 'Desk',
		price: 150,
		stock: 2
	},
	{
		sku: 'C-3',
		name: 'Chair',
		price: 80,
		stock: 9
	}
];
const after = [
	// Reordered, one price changed, one row gone, one new, a column added.
	{
		sku: 'C-3',
		name: 'Chair',
		price: 80,
		stock: 9,
		color: 'black'
	},
	{
		sku: 'A-1',
		name: 'Lamp',
		price: 22.5,
		stock: 5,
		color: 'white'
	},
	{
		sku: 'D-4',
		name: 'Shelf',
		price: 60,
		stock: 1,
		color: 'oak'
	}
];

describe('diffRows', () => {
	const d = diffRows(before, after);

	it('matches by the key column, not position; reports added, removed, changed, same', () => {
		expect(d.key).toBe('sku');
		expect(d.rows.map((r) => [r.key, r.status, r.changed])).toEqual([
			['C-3', 'same', []],
			['A-1', 'changed', ['price']],
			['D-4', 'added', []],
			['B-2', 'removed', []]
		]);
		expect(d.counts).toEqual({
			added: 1,
			removed: 1,
			changed: 1,
			expected: 0,
			same: 1
		});
	});
	it('a column only one side has is added or removed, not a change on every row', () => {
		expect(d.columns.find((c) => c.name === 'color')?.side).toBe('added');
		expect(
			diffRows(after, before).columns.find((c) => c.name === 'color')?.side
		).toBe('removed');
	});
	it('by position when asked, or when no column tells rows apart', () => {
		expect(diffRows(before, after, null).rows.map((r) => r.status)).toEqual([
			'changed',
			'changed',
			'changed'
		]);
		expect(
			diffRows([{ a: 1 }, { a: 1 }], [{ a: 1 }, { a: 2 }]).key
		).toBeUndefined();
	});
	it('keys: an ID-like column before a name, which can change', () => {
		expect(
			keyCandidates(
				[{ name: 'a', orderNumber: 'X1' }],
				[{ name: 'a', orderNumber: 'X1' }]
			)
		).toEqual(['orderNumber', 'name']);
	});
});

describe('rowLists', () => {
	it('two files of rows opened together', () => {
		expect(rowLists({ v1: before, v2: after })?.[0]).toBe('v1');
		expect(rowLists({ a: before })).toBeUndefined();
		expect(rowLists({ a: { x: 1 }, b: { x: 2 } })).toBeUndefined();
	});
});

describe('what the rules let pass', () => {
	it('a value a rule lets pass isn’t changed, but is listed as passed', () => {
		const rules = compareRules(
			parseAui('{ "price": { "compare": { "tolerance": 0.01 } } }').auiOptions,
			[],
			undefined,
			2
		);
		const d = diffRows(
			[{ sku: 'A', price: 1, name: 'Tea' }],
			[{ sku: 'A', price: 1.004, name: 'Tea' }],
			'sku',
			rules
		);
		expect(d.rows[0]).toMatchObject({
			status: 'same',
			changed: [],
			passed: ['price']
		});
	});

	it('without rules nothing passes: every difference is a change', () => {
		const d = diffRows([{ a: 1 }], [{ a: 2 }], null);
		expect(d.rows[0]).toMatchObject({ changed: ['a'], passed: [] });
	});
});

describe('expected changes', () => {
	const oct = [
		{ id: 'E04', salary: 2800 },
		{ id: 'E17', salary: 3000 },
		{ id: 'E20', salary: 3100 }
	];
	const expected = {
		E17: { salary: { from: 3000, to: 3300, note: 'Raise, HR ticket 412.' } },
		E20: { salary: { from: 3100, to: 3400 } }
	};

	it('a change exactly as expected isn’t a change, and is counted as expected', () => {
		const nov = [
			{ id: 'E04', salary: 2950 },
			{ id: 'E17', salary: 3300 },
			{ id: 'E20', salary: 3400 }
		];
		const d = diffRows(oct, nov, 'id', undefined, expected);
		expect(d.rows.map((r) => [r.key, r.status, r.changed, r.expected])).toEqual(
			[
				['E04', 'changed', ['salary'], []],
				['E17', 'expected', [], ['salary']],
				['E20', 'expected', [], ['salary']]
			]
		);
		expect(d.counts).toMatchObject({ changed: 1, expected: 2 });
		expect(d.missed).toEqual([]);
	});

	it('another change to the value is a change, and the expected one is said not to have happened', () => {
		const nov = [
			{ id: 'E04', salary: 2800 },
			{ id: 'E17', salary: 3600 },
			{ id: 'E20', salary: 3100 }
		];
		const d = diffRows(oct, nov, 'id', undefined, expected);
		expect(d.rows.find((r) => r.key === 'E17')?.changed).toEqual(['salary']);
		expect(d.missed).toEqual([
			expect.objectContaining({ key: 'E17', field: 'salary', now: 3600 }),
			expect.objectContaining({ key: 'E20', field: 'salary', now: 3100 })
		]);
	});

	it('next month, a change approved before says nothing, and doesn’t clear a new one', () => {
		const dec = [
			{ id: 'E04', salary: 2950 },
			{ id: 'E17', salary: 3600 },
			{ id: 'E20', salary: 3400 }
		];
		const nov = [
			{ id: 'E04', salary: 2950 },
			{ id: 'E17', salary: 3300 },
			{ id: 'E20', salary: 3400 }
		];
		const d = diffRows(nov, dec, 'id', undefined, expected);
		expect(d.rows.find((r) => r.key === 'E17')?.status).toBe('changed');
		expect(d.missed).toEqual([]);
	});
});
