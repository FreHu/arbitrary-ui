import { describe, expect, it } from 'vitest';
import { cellsAt, tidyCells, type TreemapNode } from './treemap-cells';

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
