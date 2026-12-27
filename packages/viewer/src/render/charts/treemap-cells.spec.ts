import { amountIn } from '@arbitrary-ui/core/infer/values/money';
import { describe, expect, it } from 'vitest';
import { columnKey, type Row } from '@arbitrary-ui/core/infer/shape';
import { buildTree } from '@arbitrary-ui/core/infer/shapes/tree';
import {
	cellsAt,
	tidyCells,
	treeCells,
	treeMeasure,
	type TreemapNode
} from './treemap-cells';

const cell = (
	label: string,
	value: number,
	children?: TreemapNode[]
): TreemapNode => ({ label, value, display: String(value), children });
const labels = (cells: TreemapNode[]) => cells.map((c) => c.label);

describe('tidyCells', () => {
	it('keeps the positive amounts, biggest first', () => {
		const tidy = tidyCells([
			cell('small', 1),
			cell('zero', 0),
			cell('big', 9),
			cell('minus', -3),
			cell('nan', NaN),
			cell('inf', Infinity)
		]);
		expect(labels(tidy)).toEqual(['big', 'small']);
	});

	it('tidies the cells inside a group too', () => {
		const [group] = tidyCells([
			cell('docs', 60, [cell('a', 10), cell('b', 0), cell('c', 50)])
		]);
		expect(labels(group.children!)).toEqual(['c', 'a']);
	});

	it('leaves the given cells as they were', () => {
		const given = [cell('a', 1), cell('b', 2)];
		tidyCells(given);
		expect(labels(given)).toEqual(['a', 'b']);
	});
});

describe('cellsAt', () => {
	const top = tidyCells([
		cell('src', 75, [cell('a.ts', 50), cell('b.ts', 25)]),
		cell('README.md', 40)
	]);

	it('gives the top cells for no path', () => {
		expect(labels(cellsAt(top, []))).toEqual(['src', 'README.md']);
	});

	it('gives the cells of the group the path opens', () => {
		expect(labels(cellsAt(top, ['src']))).toEqual(['a.ts', 'b.ts']);
	});

	it('stops where the path stops leading: a name that is gone, a cell with no cells', () => {
		expect(labels(cellsAt(top, ['gone']))).toEqual(['src', 'README.md']);
		expect(labels(cellsAt(top, ['src', 'a.ts']))).toEqual(['a.ts', 'b.ts']);
	});
});

describe('treeMeasure', () => {
	const [size, cost] = [columnKey('size'), columnKey('cost')];

	it('takes the summed column the measure names, else the first', () => {
		expect(treeMeasure([size, cost], cost)).toBe(cost);
		expect(treeMeasure([size, cost], undefined)).toBe(size);
		expect(treeMeasure([size, cost], columnKey('count'))).toBe(size);
	});

	it('has none where the table sums nothing', () => {
		expect(treeMeasure([], cost)).toBeUndefined();
	});
});

describe('treeCells', () => {
	const [path, size] = [columnKey('path'), columnKey('size')];
	const rows: Row[] = [
		{ key: 0, cells: { path: 'src/a.ts', size: 50 } },
		{ key: 1, cells: { path: 'src/b.ts', size: 25.5 } },
		{ key: 2, cells: { path: 'README.md', size: '40' } }
	];
	const tree = buildTree(
		rows,
		(r) => String(r.cells.path).split('/'),
		() => false
	);
	const cells = treeCells(tree, size, {
		amountOf: amountIn,
		keyColumn: path,
		text: (n, cells) => (cells ? `${n} B` : `${n} B in all`)
	});

	it('sizes a row by its amount and a group by its rows’ sum', () => {
		expect(cells.map((c) => [c.label, c.value])).toEqual([
			['src', 75.5],
			['README.md', 40]
		]);
		expect(cells[0].children!.map((c) => [c.label, c.value])).toEqual([
			['a.ts', 50],
			['b.ts', 25.5]
		]);
	});

	it('writes a row’s amount with its row, and a group’s sum without one', () => {
		expect(cells[0].display).toBe('75.5 B in all');
		expect(cells[0].children![0].display).toBe('50 B');
	});

	it('names a row with no segments of its own by its key column', () => {
		const [own] = treeCells(
			[{ kind: 'leaf', row: rows[2], label: [], depth: 0 }],
			size,
			{ amountOf: amountIn, keyColumn: path, text: String }
		);
		expect(own.label).toBe('README.md');
	});
});
