import { describe, expect, it } from 'vitest';
import { parseAui } from './aui';
import { compareRules, sameUnder } from './compare';
import { diffRows } from './diff';
import { comparisonOf, markdownOf } from './patch';
import { pivotShape } from './shape';

/**
 * Builds a product export: each product has two sizes with a SKU and a price, and a third image on a row of
 * its own with no SKU.
 */
const products = (n: number) =>
	Array.from({ length: n }, (_, p) => {
		const handle = `product-${p}`;
		const image = (i: number) => ({
			handle,
			image: `https://shop.test/${handle}-${i}.jpg`,
			position: i
		});
		return [
			{ ...image(1), sku: `S-${p}-1`, price: 10 },
			{ ...image(2), sku: `S-${p}-2`, price: 10 },
			{ ...image(3) }
		] as Record<string, unknown>[];
	}).flat();

const added = { handle: 'aaa-new', sku: 'N-1', price: 5 };
/** Lists what a diff found that isn't the same: the item's name, its status, the fields changed. */
const found = (d: ReturnType<typeof diffRows>) =>
	d.rows
		.filter((r) => r.status !== 'same')
		.map((r) => [r.label, r.status, ...r.changed]);
const rulesOf = (aui: object, sides: 1 | 2 = 2) => {
	const { auiOptions } = parseAui(JSON.stringify(aui));
	return compareRules(auiOptions, [], auiOptions.$, sides);
};

describe('two lists where some items lack the key', () => {
	const before = products(20);
	const after = structuredClone(before);
	after[4].price = 11;
	after.unshift(added);

	it('match by the key where it is, by what they hold where it isn’t', () => {
		const expected = [
			['sku N-1', 'added'],
			['sku S-1-2', 'changed', 'price']
		];
		const guessed = diffRows(before, after);
		expect(guessed.key).toBe('sku');
		expect(found(guessed)).toEqual(expected);
		const stated = diffRows(
			before,
			after,
			undefined,
			rulesOf({ $: { compare: { by: 'sku' } } })
		);
		expect(stated.key).toBe('sku');
		expect(stated.keyProblem).toBeUndefined();
		expect(found(stated)).toEqual(expected);
	});

	it('match one without it that changed by its handle and place, the others left alone', () => {
		const changed = structuredClone(after);
		changed[3].image = 'https://shop.test/new.jpg';
		expect(found(diffRows(before, changed))).toEqual([
			['sku N-1', 'added'],
			['handle product-0, position 3', 'changed', 'image'],
			['sku S-1-2', 'changed', 'price']
		]);
	});

	it('tell one added or removed without the key from one that changed', () => {
		const changed = structuredClone(before);
		changed.splice(2, 1);
		changed.splice(10, 0, { handle: 'product-3', image: 'x', position: 4 });
		expect(found(diffRows(before, changed))).toEqual([
			['handle product-3, position 4', 'added'],
			['handle product-0, position 3', 'removed']
		]);
	});

	it('match an item that got its key since', () => {
		const changed = structuredClone(before);
		changed[2].sku = 'S-0-3';
		expect(found(diffRows(before, changed))).toEqual([
			['sku S-0-3', 'changed', 'sku']
		]);
	});

	it('pair one that nothing names with the one at its place between items that match', () => {
		const list = [
			{ sku: 'A', note: 'x' },
			{ note: 'first', qty: 1 },
			{ sku: 'B', note: 'x' },
			{ note: 'second', qty: 1 },
			{ sku: 'C', note: 'x' }
		];
		const next = structuredClone(list) as Record<string, unknown>[];
		next[3].note = 'second, changed';
		next.unshift({ note: 'zero', qty: 9 });
		expect(found(diffRows(list, next))).toEqual([
			['[0]', 'added'],
			['[3]', 'changed', 'note']
		]);
	});
});

describe('two lists with no key', () => {
	const list = ['a', 'b', 'c', 'd', 'a'].map((city, i) => ({
		city,
		ok: true,
		n: i % 2
	}));

	it('match by what they hold: one item added at the top is one change', () => {
		const d = diffRows(list, [{ city: 'new', ok: false, n: 7 }, ...list]);
		expect(d.key).toBeUndefined();
		expect(d.matchedBy).toBe('values');
		expect(found(d)).toEqual([['[0]', 'added']]);
	});

	it('match one that changed with its place among the others', () => {
		const next = structuredClone(list);
		next[2].n = 5;
		expect(
			found(diffRows(list, [...next, { city: 'z', ok: false, n: 9 }]))
		).toEqual([
			['[2]', 'changed', 'n'],
			['[5]', 'added']
		]);
	});

	it('match by place when asked', () => {
		const d = diffRows(list, [{ city: 'new', ok: false, n: 7 }, ...list], null);
		expect(d.matchedBy).toBe('position');
		expect(d.counts).toMatchObject({ added: 1, changed: 5 });
	});
});

describe('the key guessed where some items lack it', () => {
	/** Gives `n` items, the first `without` of them with no code. */
	const coded = (n: number, without: number) =>
		Array.from({ length: n }, (_, i) => ({
			city: i % 2 ? 'Brno' : 'Praha',
			...(i >= without && { code: `C${i}` })
		}));

	it('is one that two thirds of the items have, in both lists', () => {
		expect(diffRows(coded(9, 3), coded(9, 3)).key).toBe('code');
		expect(diffRows(coded(9, 4), coded(9, 4)).key).toBeUndefined();
		expect(diffRows(coded(9, 0), coded(9, 4)).key).toBeUndefined();
	});

	it('is a column named as an id or a code: any other may be a note on a few', () => {
		const noted = coded(9, 3).map(({ code, ...r }) => ({ ...r, remark: code }));
		expect(diffRows(noted, noted).key).toBeUndefined();
	});

	it('gives way to an id every item has, not to a column whose name says nothing', () => {
		const stamped = coded(9, 1).map((r, i) => ({ ...r, stamp: `t${i}` }));
		expect(diffRows(stamped, stamped).key).toBe('code');
		const both = stamped.map((r, i) => ({ ...r, id: i }));
		expect(diffRows(both, both).key).toBe('id');
	});
});

describe('a stated key that can’t be used', () => {
	const before = [
		{ id: 1, color: 'red' },
		{ id: 2, color: 'red' },
		{ id: 3, color: 'blue' }
	];
	const by = (field: string) =>
		diffRows(
			before,
			before,
			undefined,
			rulesOf({ $: { compare: { by: field } } })
		);

	it('is said, with the value several items have', () => {
		const d = by('color');
		expect(d.key).toBe('id');
		expect(d.keyProblem).toEqual({
			field: 'color',
			reason: 'repeated',
			side: 'before',
			value: 'red',
			count: 2
		});
	});

	it('is said when no item has it', () => {
		expect(by('colour').keyProblem).toEqual({
			field: 'colour',
			reason: 'missing',
			side: 'before'
		});
	});

	it('is named by its files in a comparison, and what matches instead', () => {
		const c = comparisonOf(
			{ old: before, new: before },
			{ $: { view: 'diff', compare: { by: 'color' } } }
		)!;
		expect(c.keyNotes).toEqual([
			'Items can’t be matched by “color”: 2 items in old have “red”. They are matched by “id” instead.'
		]);
	});

	it('is said for a list inside a document, by its path', () => {
		const order = (skus: string[]) => ({
			lines: skus.map((sku, n) => ({ sku, n }))
		});
		const said = (a: object, b: object, field = 'sku') =>
			comparisonOf({ a, b }, { lines: { compare: { by: field } } })!.keyNotes;
		expect(said(order(['A', 'B']), order(['B', 'A']))).toEqual([]);
		expect(said(order(['A', 'B']), order(['A', 'A']))).toEqual([
			'Items of $.*.lines can’t be matched by “sku”: 2 items of a list in b have “A”.'
		]);
		expect(said(order(['A']), order(['A']), 'code')).toEqual([
			'Items of $.*.lines can’t be matched by “code”: none in a has it.'
		]);
	});

	it('is said where nothing compared is a list', () => {
		expect(
			comparisonOf(
				{ a: { x: 1 }, b: { x: 2 } },
				{ $: { compare: { by: 'sku' } } }
			)!.keyNotes
		).toEqual([
			'Nothing is matched by “sku”: the files compared are objects, not lists. Set “by” on the list’s field.'
		]);
	});
});

describe('a list inside documents where some items lack the key', () => {
	const doc = { rows: products(4) };
	const next = structuredClone(doc);
	next.rows[4].price = 11;
	next.rows.unshift(added);
	const options = { rows: { compare: { by: 'sku' } } };

	it('is matched the same in the differences handed on', () => {
		const c = comparisonOf({ a: doc, b: next }, options)!;
		expect(markdownOf(c.changes, c).split('\n').slice(2)).toEqual([
			'- `rows.S-1-2.price`: `10` → `11`',
			'- `rows.-` added: `{"handle":"aaa-new","sku":"N-1","price":5}`'.replace(
				'rows.-',
				'rows.{"handle":"aaa-new","sku":"N-1","price":5}'
			),
			''
		]);
	});

	it('is matched the same in the pivot', () => {
		const shape = pivotShape(
			{ a: doc, b: next },
			'differs',
			rulesOf(options, 1)
		);
		if (shape.kind !== 'table') throw new Error(shape.kind);
		const differ = shape.rows.filter((r) => r.cells.a !== r.cells.b);
		expect(differ.map((r) => r.key)).toEqual([
			'rows.S-1-2.price',
			'rows.N-1.handle',
			'rows.N-1.sku',
			'rows.N-1.price'
		]);
	});

	it('is the same in any order, and not with one item changed', () => {
		const rules = rulesOf(options, 1);
		const turned = { rows: structuredClone(doc.rows).reverse() };
		expect(sameUnder(doc, turned, rules)).toBe(true);
		turned.rows[0].position = 9;
		expect(sameUnder(doc, turned, rules)).toBe(false);
	});

	it('matches items by an id field most of them have, with no rule', () => {
		const list = ['x', 'y', undefined, 'z'].map((id, n) => ({
			...(id && { id }),
			n
		}));
		const c = comparisonOf(
			{ a: { list }, b: { list: [{ id: 'new', n: 9 }, ...list] } },
			{}
		)!;
		expect(c.changes).toHaveLength(1);
	});
});
