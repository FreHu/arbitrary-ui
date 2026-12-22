import { describe, expect, it } from 'vitest';
import { parseAui, type ExpectedChanges } from './aui';
import { compareRules } from './compare';
import { ExpectedPlaces } from './expected-places';
import { listKeys } from './list-keys';
import { comparisonOf } from './patch';

type Doc = Record<string, unknown>;
const orders = (...of: [id: number, status: string][]): Doc => ({
	lines: of.map(([id, status]) => ({ id, status }))
});
const PAID = { status: { from: 'new', to: 'paid', note: 'Paid.' } };

/** Lists what still counts as a difference, and what was expected, as `diff` says both. */
function said(a: Doc, b: Doc, expected: ExpectedChanges, compare?: object) {
	const { auiOptions } = parseAui(
		JSON.stringify({ $: { expected }, ...compare })
	);
	const c = comparisonOf({ a, b }, auiOptions)!;
	const names = (l: { label: string[] }[]) => l.map((x) => x.label.join('.'));
	return { changes: names(c.changes), expected: names(c.expected!) };
}

/** Says where the page keeps an expected change of the value at `path`. */
function kept(a: Doc, b: Doc, path: (string | number)[], options = {}) {
	const { auiOptions } = parseAui(JSON.stringify(options));
	const rules = compareRules(auiOptions, [], auiOptions.$, 1);
	return new ExpectedPlaces(
		undefined,
		[a, b],
		rules,
		listKeys(() => [[a, b]], rules)
	).place(path);
}

describe('an expected change of an item in a list', () => {
	const before = orders([1, 'new'], [2, 'new']);
	const after = orders([1, 'paid'], [2, 'paid']);

	it('names the item with the number as its key, as saved before, and no other', () => {
		expect(said(before, after, { '$.lines[1]': PAID })).toEqual({
			changes: ['lines.2.status'],
			expected: ['lines.1.status']
		});
	});

	it('names an item by its key as text, whatever its place', () => {
		expect(said(before, after, { '$.lines["2"]': PAID })).toEqual({
			changes: ['lines.1.status'],
			expected: ['lines.2.status']
		});
	});

	it('that is gone names no other at its place', () => {
		const [a, b] = [
			orders([5, 'new'], [7, 'new']),
			orders([5, 'paid'], [7, 'paid'])
		];
		expect(said(a, b, { '$.lines["1"]': PAID }).expected).toEqual([]);
		// A bare number is a place where no item has it as its key.
		expect(said(a, b, { '$.lines[1]': PAID }).expected).toEqual([
			'lines.7.status'
		]);
	});

	it('is kept by its key as text, and by its place where it has no key', () => {
		expect(kept(before, after, ['lines', 0, 'status'])).toEqual({
			key: '$.lines["1"]',
			field: 'status'
		});
		const keyless = (n: number) => ({ list: [{ n: 1 }, { n }] });
		expect(kept(keyless(2), keyless(3), ['list', 1, 'n'])).toEqual({
			key: '$.list[1]',
			field: 'n'
		});
		expect(kept({ a: { 7: 1 } }, { a: { 7: 2 } }, ['a', '7'])).toEqual({
			key: '$.a',
			field: '7'
		});
	});

	it('names one inside an item of another list', () => {
		const deep = (status: string) => ({
			orders: [
				orders([1, 'x']),
				{ id: 9, ...orders([3, 'new'], [1, status]) }
			].map((o, i) => ({ id: 10 + i, ...o }))
		});
		const [a, b] = [deep('new'), deep('paid')];
		const at = kept(a, b, ['orders', 1, 'lines', 1, 'status']);
		expect(said(a, b, { [at.key]: PAID })).toEqual({
			changes: [],
			expected: ['orders.9.lines.1.status']
		});
	});
});
