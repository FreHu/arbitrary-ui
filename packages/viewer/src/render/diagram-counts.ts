// Counts things found in the document (search matches, schema errors) at the row of the diagram
// that draws each.
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { MergedShape, StructureMatch } from './structure-layout';

/** Holds a number of things found at a place in the document. */
export interface Found {
	path: Path;
	count: number;
}

/** Holds the counts per row, by the shape of the row's box ('' for a box's own key), and the rows in the order first found. */
export interface RowCounts {
	byBox: Map<MergedShape, Map<string, number>>;
	rows: StructureMatch[];
}

/** Adds up what was found per row of the box that draws it; what no box draws is left out. */
export function countByBoxRow(
	found: Iterable<Found>,
	matchFor: (path: Path) => StructureMatch | undefined
): RowCounts {
	const byBox = new Map<MergedShape, Map<string, number>>();
	const rows: StructureMatch[] = [];
	for (const f of found) {
		const m = matchFor(f.path);
		const box = m?.path.at(-1);
		if (!m || !box) continue;
		const counts = byBox.get(box) ?? new Map<string, number>();
		byBox.set(box, counts);
		const row = m.row ?? '';
		if (!counts.has(row)) rows.push(m);
		counts.set(row, (counts.get(row) ?? 0) + f.count);
	}
	return { byBox, rows };
}
