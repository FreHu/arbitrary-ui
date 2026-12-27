import { exactSum } from '@arbitrary-ui/core/infer/exact-sum';
import { amountIn } from '@arbitrary-ui/core/infer/values/money';
import type { ColumnKey, Row } from '@arbitrary-ui/core/infer/shape';
import type { TreeNode } from '@arbitrary-ui/core/infer/shapes/tree';
import type { Slice } from './pie-slices';

/** Describes a treemap's cell: a group's share, and the cells inside it where it has any (a folder's). */
export interface TreemapNode extends Slice {
	children?: TreemapNode[];
}

/** Keeps the cells worth a rectangle (a positive amount), biggest first, at every level. */
export const tidyCells = (nodes: TreemapNode[]): TreemapNode[] =>
	nodes
		.filter((c) => Number.isFinite(c.value) && c.value > 0)
		.sort((a, b) => b.value - a.value)
		.map((c) => (c.children ? { ...c, children: tidyCells(c.children) } : c));

/** Lists the cells of the group `path` opens, following it as far as it still leads. */
export function cellsAt(top: TreemapNode[], path: string[]): TreemapNode[] {
	let level = top;
	for (const label of path) {
		const next = level.find((c) => c.label === label)?.children;
		if (!next?.length) break;
		level = next;
	}
	return level;
}

/**
 * Finds the column a tree table's treemap sizes its rectangles by: among the columns it sums, the
 * one `measure` names (a measure of one currency's amounts names its column), else the first.
 * None where the table sums nothing.
 */
export function treeMeasure(
	summed: readonly ColumnKey[],
	measure: ColumnKey | undefined
): ColumnKey | undefined {
	return summed.find((c) => c === measure) ?? summed[0];
}

/**
 * Turns a tree table's lines into a treemap's cells: a row by its amount in `column`, a group by its
 * rows' sum. A cell is named by its segments; a group's own row has none, and goes by the value
 * in the tree's column (`keyColumn`).
 */
export function treeCells(
	tree: readonly TreeNode[],
	column: ColumnKey,
	o: {
		keyColumn?: ColumnKey;
		/** Reads the column's amounts, where its cells state them as text. */
		amountOf?: (v: unknown) => number | undefined;
		/** Writes an amount as the column shows it, with its row's cells where it has a row. */
		text: (n: number, cells?: Row['cells']) => string;
	}
): TreemapNode[] {
	const named = (n: TreeNode) => {
		if (n.label.length || n.kind !== 'leaf' || o.keyColumn === undefined)
			return n.label.join(' › ');
		const v = n.row.cells[o.keyColumn];
		return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
	};
	const node = (n: TreeNode): TreemapNode => {
		if (n.kind === 'leaf') {
			const v = (o.amountOf ?? amountIn)(n.row.cells[column]) ?? 0;
			return { label: named(n), value: v, display: o.text(v, n.row.cells) };
		}
		const children = n.children.map(node);
		const sum = Number(exactSum(children.map((k) => k.value)));
		return { label: named(n), value: sum, display: o.text(sum), children };
	};
	return tree.map(node);
}
