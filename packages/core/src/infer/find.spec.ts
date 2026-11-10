import { describe, expect, it } from 'vitest';
import { DocumentSearch, findInDocument } from './find';

const doc = {
	customer: { name: 'Žofie Nováková', city: 'Brno' },
	orders: [
		{ id: 'ORD-1', total: 120, paid: true },
		{ id: 'ORD-2', total: 1120, note: null }
	]
};

describe('findInDocument', () => {
	it('finds keys and values in document order, case and accents aside', () => {
		expect(findInDocument(doc, 'zofie').paths).toEqual([['customer', 'name']]);
		expect(findInDocument(doc, 'CITY').paths).toEqual([['customer', 'city']]);
		expect(findInDocument(doc, 'ord-').paths).toEqual([
			['orders', 0, 'id'],
			['orders', 1, 'id']
		]);
	});

	it('reads numbers, true/false and null as text; a list position is not a key', () => {
		expect(findInDocument(doc, '120').paths).toEqual([
			['orders', 0, 'total'],
			['orders', 1, 'total']
		]);
		expect(findInDocument(doc, 'true').paths).toEqual([['orders', 0, 'paid']]);
		expect(findInDocument(doc, 'null').paths).toEqual([['orders', 1, 'note']]);
		// 120, 1120, ORD-1.
		expect(findInDocument(doc, '1').total).toBe(3);
	});

	it('keeps the first paths it is asked to, and counts them all', () => {
		const many = Array.from({ length: 50 }, (_, i) => ({ name: `item ${i}` }));
		const found = findInDocument(many, 'item', 10);
		expect(found.total).toBe(50);
		expect(found.paths).toHaveLength(10);
		expect(found.paths[9]).toEqual([9, 'name']);
	});

	it('walks a document nested thousands of levels deep', () => {
		let deep: unknown = 'bottom';
		for (let i = 0; i < 10_000; i++) deep = { next: deep };
		const found = findInDocument(deep, 'bottom');
		expect(found.paths[0]).toHaveLength(10_000);
	});

	it('searches a slice at a time, picking up where it stopped', () => {
		const many = Array.from({ length: 5000 }, (_, i) => ({
			name: `item ${i}`
		}));
		const search = new DocumentSearch(many, 'item');
		let slices = 0;
		// A deadline already past: each run does its first thousand values, then stops.
		while (!search.run(0)) slices++;
		expect(slices).toBeGreaterThan(5);
		expect(search.found).toEqual(findInDocument(many, 'item'));
	});

	it('finds nothing for an empty query', () => {
		expect(findInDocument(doc, '')).toEqual({ paths: [], total: 0 });
	});
});
