// Lays out the files of a markdown document as boxes: one per open document, a row for each file it shows or links to,
// a line from a document's row to its own box. Placed as the structure's boxes are (arrange).
import {
	arrange,
	HEADER_HEIGHT,
	ROW_HEIGHT,
	ROWS_SHOWN
} from './structure-layout';
import {
	inGroups,
	type FileNode,
	type LinkedFilesModel,
	type Read
} from './linked-files.svelte.ts';

/** Describes a document's box. */
export interface LinkedBox {
	id: number;
	/** Holds the document it is of; undefined for the one shown. */
	node?: FileNode;
	/** Lists the files it shows; those past them are `hidden`. */
	rows: readonly FileNode[];
	hidden: number;
	/** Says why it lists none. */
	note?: Read;
	x: number;
	y: number;
	height: number;
	below?: boolean;
	/** Points to the row of the box it was opened from. */
	from?: { box: number; row: number };
}

/** Names the document shown, where a node's id names another. */
export const TOP = '';

/** Gives the top of a box's `row`, from the box's. */
export const rowTop = (row: number) => HEADER_HEIGHT + row * ROW_HEIGHT;

/** Lays out the document shown and every document open under it. Ids grow with depth, as `arrange` asks. */
export function layOutLinked(model: LinkedFilesModel): LinkedBox[] {
	const boxes: LinkedBox[] = [];
	const children: number[][] = [];
	const queue: Pick<LinkedBox, 'node' | 'from'>[] = [{}];
	for (let id = 0; id < queue.length; id++) {
		const { node, from } = queue[id];
		const files = node
			? model.under(node)
			: inGroups(model.under()).flatMap(([, own]) => own);
		const limit = ROWS_SHOWN + (model.more.get(node?.id ?? TOP) ?? 0);
		// An open document's row shows however far down it is: its box hangs from it.
		const rows = files.filter((f, i) => i < limit || f.read);
		const hidden = files.length - rows.length;
		const lines = Math.max(rows.length, 1) + (hidden ? 1 : 0);
		boxes.push({
			id,
			node,
			rows,
			hidden,
			...(node?.read && !files.length && { note: node.read }),
			x: 0,
			y: 0,
			height: rowTop(lines),
			from
		});
		children.push([]);
		if (from) children[from.box].push(id);
		for (const [row, n] of rows.entries())
			if (n.read) queue.push({ node: n, from: { box: id, row } });
	}
	return arrange(boxes, children);
}
