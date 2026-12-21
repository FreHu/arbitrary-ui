import type { Row } from '../shape';

export interface TreeGroup {
	kind: 'group';
	/** Identifies the group, stable across renders and filters: the segments up to here. */
	id: string;
	/** Lists the segments this line stands for; several when single-child chains were merged. */
	label: string[];
	depth: number;
	/** Counts the leaves underneath, and how many of them are flagged (differ, or miss a value). */
	size: number;
	flagged: number;
	/** Counts the leaves with something wrong in what they say (a translation's placeholders). */
	wrong: number;
	children: TreeNode[];
}

export interface TreeLeaf {
	kind: 'leaf';
	row: Row;
	label: string[];
	depth: number;
}

export type TreeNode = TreeGroup | TreeLeaf;

interface Draft {
	children: Map<string, Draft>;
	row?: Row;
}

/**
 * Tells whether a row stands for a group rather than a line of its own: an empty folder, which keeps
 * its group line with nothing under it.
 */
export type IsBranch = (r: Row) => boolean;

const SEP = '\u0000';

/** Lists the key segments a group stands for, from the root: `["app"]`, `["paths", "/orders"]`. */
export const groupSegments = (g: TreeGroup) => g.id.split(SEP);

/**
 * Groups rows by their key segments, keeping the order rows arrive in (so a sort carries over).
 * A group with a single child merges into it: `paths` › `/orders` › `get` becomes one group
 * labeled with all three when nothing branches in between. A row `isBranch` says stands for a group
 * makes only that group: a folder with nothing in it is an empty group, not a line.
 */
export function buildTree(
	rows: Row[],
	segmentsOf: (r: Row) => string[],
	isFlagged: (r: Row) => boolean,
	isBranch?: IsBranch,
	isWrong?: (r: Row) => boolean
): TreeNode[] {
	const root: Draft = { children: new Map() };
	for (const r of rows) {
		let node = root;
		for (const s of segmentsOf(r)) {
			let next = node.children.get(s);
			if (!next) node.children.set(s, (next = { children: new Map() }));
			node = next;
		}
		if (!isBranch?.(r)) node.row = r;
	}
	return finish(root, [], 0, isFlagged, isWrong ?? (() => false));
}

function finish(
	draft: Draft,
	path: string[],
	depth: number,
	isFlagged: (r: Row) => boolean,
	isWrong: (r: Row) => boolean
): TreeNode[] {
	const out: TreeNode[] = [];
	for (const [seg, child] of draft.children) {
		let label = [seg];
		let node = child;
		while (!node.row && node.children.size === 1) {
			const [[s, only]] = node.children;
			label = [...label, s];
			node = only;
		}
		const at = [...path, ...label];
		if (node.children.size === 0 && node.row) {
			out.push({
				kind: 'leaf',
				row: node.row,
				label,
				depth
			});
			continue;
		}
		const children = finish(node, at, depth + 1, isFlagged, isWrong);
		// A key that is a value in one column and an object in another: the value comes first.
		if (node.row)
			children.unshift({
				kind: 'leaf',
				row: node.row,
				label: [],
				depth: depth + 1
			});
		const leaves = collectLeaves(children);
		out.push({
			kind: 'group',
			id: at.join(SEP),
			label,
			depth,
			size: leaves.length,
			flagged: leaves.filter(isFlagged).length,
			wrong: leaves.filter(isWrong).length,
			children
		});
	}
	return out;
}

function collectLeaves(nodes: TreeNode[]): Row[] {
	return nodes.flatMap((n) =>
		n.kind === 'leaf' ? [n.row] : collectLeaves(n.children)
	);
}

/** Lists the lines on screen: groups, and the children of open ones. */
export function visibleNodes(
	nodes: TreeNode[],
	isOpen: (g: TreeGroup) => boolean
): TreeNode[] {
	const out: TreeNode[] = [];
	const walk = (list: TreeNode[]) => {
		for (const n of list) {
			out.push(n);
			if (n.kind === 'group' && isOpen(n)) walk(n.children);
		}
	};
	walk(nodes);
	return out;
}
