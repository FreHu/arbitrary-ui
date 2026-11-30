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
