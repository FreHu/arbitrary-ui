import { describe, expect, it } from 'vitest';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import {
	BOX_WIDTH,
	firstShapes,
	layOut,
	ROWS_SHOWN,
	type Box
} from './structure-layout';

const overlaps = (a: Box, b: Box) =>
	a.x < b.x + BOX_WIDTH
	&& b.x < a.x + BOX_WIDTH
	&& a.y < b.y + b.height
	&& b.y < a.y + a.height;

describe('structure layout', () => {
	const doc = {
		customer: { name: 'Ana', address: { city: 'Brno' } },
		orders: Array.from({ length: 50 }, (_, i) => ({
			id: i,
			lines: [{ sku: 'a', qty: 1 }]
		}))
	};

	it('draws a list of objects as one box of their fields, joined to the row that holds it', () => {
		const root = structureOf(doc);
		const boxes = layOut(root, firstShapes(root));
		expect(boxes.map((b) => b.key)).toEqual([
			undefined,
			'customer',
			'orders',
			'address',
			'lines'
		]);
		const orders = boxes[2];
		expect(orders.rows.map((r) => r.key)).toEqual(['id', 'lines']);
		expect(orders.over).toBe(50);
		expect(orders.from).toEqual({ box: 0, row: 1 });
		expect(boxes[4].from).toEqual({ box: 2, row: 1 });
		// Each level a column, no two boxes on top of each other.
		expect(boxes.map((b) => b.x)).toEqual([0, 352, 352, 704, 704]);
		for (const a of boxes)
			for (const b of boxes) if (a !== b) expect(overlaps(a, b)).toBe(false);
	});

	it('leaves a shape not drawn as a row that opens it', () => {
		const root = structureOf(doc);
		const drawn = firstShapes(root);
		const orders = layOut(root, drawn)[2].shape;
		drawn.delete(orders);
		const boxes = layOut(root, drawn);
		expect(boxes.map((b) => b.key)).toEqual([undefined, 'customer', 'address']);
		expect(boxes[0].rows[1].closed).toBe(orders);
	});

	it('draws the first levels of a big structure, not all of it', () => {
		// 30 kinds of object (fewer than make a map), each with one nested object of its own.
		const wide = Object.fromEntries(
			Array.from({ length: 30 }, (_, i) => [
				`kind${i}`,
				{ inner: { deeper: i } }
			])
		);
		const root = structureOf(wide);
		const boxes = layOut(root, firstShapes(root));
		// The top and its first 24 rows' boxes; their own children wait to be opened.
		expect(boxes).toHaveLength(1 + ROWS_SHOWN);
		expect(boxes[1].rows[0].closed).toBeDefined();
		expect(boxes[0].hidden).toBe(30 - ROWS_SHOWN);
	});
});
