import { describe, expect, it } from 'vitest';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import { countByBoxRow } from './diagram-counts';
import { matchAt } from './structure-layout';

const doc = {
	title: 'Shop',
	orders: [
		{ id: 1, lines: [{ sku: 'a' }] },
		{ id: 2, lines: [{ sku: 'b' }, { sku: 'c' }] }
	]
};
const structure = structureOf(doc);
const matchFor = (path: Path) => matchAt(structure, path);

describe('countByBoxRow', () => {
	it('adds up what is found per row of the box that draws it', () => {
		const { byBox } = countByBoxRow(
			[
				{ path: ['orders', 0, 'id'], count: 1 },
				{ path: ['orders', 1, 'id'], count: 2 },
				{ path: ['orders', 1, 'lines', 0, 'sku'], count: 4 }
			],
			matchFor
		);
		const counts = [...byBox.values()].map((rows) => Object.fromEntries(rows));
		expect(counts).toEqual([{ id: 3 }, { sku: 4 }]);
	});

	it('counts a box own key under the empty row', () => {
		const { byBox } = countByBoxRow(
			[{ path: ['orders', 0], count: 2 }],
			matchFor
		);
		expect([...byBox.values()].map((rows) => Object.fromEntries(rows))).toEqual(
			[{ '': 2 }]
		);
	});

	it('lists each row once, in the order first found', () => {
		const { rows } = countByBoxRow(
			[
				{ path: ['orders', 0, 'lines', 0, 'sku'], count: 1 },
				{ path: ['orders', 0, 'id'], count: 1 },
				{ path: ['orders', 1, 'lines', 0, 'sku'], count: 1 }
			],
			matchFor
		);
		expect(rows.map((r) => r.row)).toEqual(['sku', 'id']);
	});

	it('leaves out what no box draws', () => {
		const { byBox, rows } = countByBoxRow(
			[{ path: ['orders', 0, 'id'], count: 5 }],
			() => undefined
		);
		expect(byBox.size).toBe(0);
		expect(rows).toEqual([]);
	});
});
