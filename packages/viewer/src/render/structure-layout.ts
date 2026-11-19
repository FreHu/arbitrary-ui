import type { Path } from '@arbitrary-ui/core/infer/hints';
import {
	fitsIn,
	sameKind,
	type Field,
	type ListShape,
	type MapShape,
	type ObjectShape
} from '@arbitrary-ui/core/infer/structure';

/**
 * Describes the structure as boxes laid out left to right, one column per level: a box is what one field
 * holds (an object, a list's items, a map's values), its rows the fields inside, and a row
 * whose field holds more joins the box it holds.
 */
export interface Box {
	id: number;
	/** Holds the key that leads here; undefined at the top. */
	key?: string;
	/** Says what this is: the object, list or map shape it shows. */
	shape: ObjectShape | ListShape | MapShape;
	/** Counts the objects (a list's items, a map's values) the rows were counted over. */
	over: number;
	rows: Row[];
	/** Counts the rows past those shown. */
	hidden: number;
	x: number;
	y: number;
	height: number;
	/** Points to the row of the parent box it hangs from. */
	from?: { box: number; row: number };
}

export interface Row {
	key: string;
	field: Field;
	/** Points to the box its object, list or map is drawn in. */
	child?: number;
	/** Holds its object, list or map, when not drawn: a click draws it. */
	closed?: MergedShape;
	/** Points to the box it repeats, drawn already: recursion, folded into one box. */
	back?: number;
}

export type MergedShape = ObjectShape | ListShape | MapShape;

/** Limits the boxes drawn at first: whole levels from the top while they come to no more than this. */
const FIRST_BOXES = 30;

export const BOX_WIDTH = 280;
export const ROW_HEIGHT = 20;
export const HEADER_HEIGHT = 26;
const GAP_X = 72;
const GAP_Y = 16;
/** Sets how many rows a box shows until opened for more. */
export const ROWS_SHOWN = 24;

/** Finds what a field holds that gets a box: its object, else its list's or map's insides. */
function boxedShape(f: Field) {
	return f.object ?? f.list ?? f.map;
}

/** Finds the fields a box lists, and how many objects they were counted over. */
function rowsOf(shape: ObjectShape | ListShape | MapShape): {
	fields: [string, Field][];
	over: number;
} {
	if (shape.kind === 'object')
		return { fields: [...shape.fields], over: shape.count };
	const inner = shape.kind === 'list' ? shape.item : shape.value;
	// A list or map of objects lists the objects' fields; of anything else, one row for it.
	if (inner.object && !inner.values.string && !inner.values.number)
		return { fields: [...inner.object.fields], over: inner.object.count };
	return { fields: [['', inner]], over: inner.count };
}

/** Finds the object whose fields a box lists: its own, or its list's items', or its map's values'. */
function objectIn(shape: MergedShape): ObjectShape | undefined {
	if (shape.kind === 'object') return shape;
	return (shape.kind === 'list' ? shape.item : shape.value).object;
}

/**
 * Finds the recursion: the nearest of `above` (a box and those it hangs from, nearest first) that `shape`
 * repeats, as a schema inside a schema or a tree node's `children` do. Returns its index in `above`.
 */
function repeated(
	shape: MergedShape,
	above: (ObjectShape | undefined)[]
): number {
	const o = objectIn(shape);
	if (!o) return -1;
	return above.findIndex((a) => a && (a === o || sameKind(a, o)));
}

/** Lists the shapes a box's rows lead to, in order. */
function childShapes(shape: MergedShape): MergedShape[] {
	return rowsOf(shape)
		.fields.slice(0, ROWS_SHOWN)
		.flatMap(([k, f]) => {
			const inner = k === '' ? undefined : boxedShape(f);
			return inner ? [inner] : [];
		});
}

/**
 * Picks the shapes to draw at first: the top and its children, then each further level whole while
 * the boxes come to no more than FIRST_BOXES. A big structure starts as its outline, opened a
 * box at a time from there. Shapes that repeat one above them aren't drawn: they point back.
 */
export function firstShapes(root: Field): Set<MergedShape> {
	const drawn = new Set<MergedShape>();
	const top = boxedShape(root);
	if (!top) return drawn;
	type Entry = { shape: MergedShape; above: (ObjectShape | undefined)[] };
	let level: Entry[] = [{ shape: top, above: [] }];
	for (let depth = 0; level.length; depth++) {
		if (depth > 1 && drawn.size + level.length > FIRST_BOXES) break;
		for (const e of level) drawn.add(e.shape);
		level = level.flatMap((e) => {
			const above = [objectIn(e.shape), ...e.above];
			return childShapes(e.shape)
				.filter((s) => repeated(s, above) < 0)
				.map((shape) => ({ shape, above }));
		});
	}
	return drawn;
}

/**
 * Lays out the shapes in `drawn`, the rest left as rows that open them. Iterative: a box's
 * children are placed after it, then each parent is centred on its children's span, deepest
 * first.
 */
export function layOut(
	root: Field,
	drawn: Pick<ReadonlySet<MergedShape>, 'has'>,
	allRows: Pick<ReadonlySet<MergedShape>, 'has'> = new Set(),
	/** Lists rows shown past a box's first ones, by key: a search's match far down a long box. */
	alsoRows: ReadonlyMap<MergedShape, ReadonlySet<string>> = new Map()
): Box[] {
	const boxes: Box[] = [];
	const top = boxedShape(root);
	if (!top) return boxes;
	const children: number[][] = [];
	// Breadth first, so ids follow levels and a box's id is stable as long as the structure is.
	const queue: [
		ObjectShape | ListShape | MapShape,
		string | undefined,
		Box['from'],
		number
	][] = [[top, undefined, undefined, 0]];
	const depthOf: number[] = [];
	for (let q = 0; q < queue.length; q++) {
		const [shape, key, from, depth] = queue[q];
		const id = boxes.length;
		const { fields, over } = rowsOf(shape);
		const also = alsoRows.get(shape);
		const shown = allRows.has(shape)
			? fields
			: fields.filter(([k], i) => i < ROWS_SHOWN || also?.has(k));
		const rows: Row[] = shown.map(([k, field]) => ({ key: k, field }));
		boxes.push({
			id,
			key,
			shape,
			over,
			rows,
			hidden: fields.length - shown.length,
			x: depth * (BOX_WIDTH + GAP_X),
			y: 0,
			height:
				HEADER_HEIGHT
				+ (rows.length + (fields.length > shown.length ? 1 : 0)) * ROW_HEIGHT,
			from
		});
		depthOf.push(depth);
		children.push([]);
		if (from) children[from.box].push(id);
		// This box and those it hangs from, nearest first: what a row's shape may repeat.
		const line: number[] = [];
		for (
			let b: number | undefined = id;
			b !== undefined;
			b = boxes[b].from?.box
		)
			line.push(b);
		const above = line.map((b) => objectIn(boxes[b].shape));
		rows.forEach((row, r) => {
			// A row of a list's or map's own values (key '') is the box itself, not a child.
			const inner = row.key === '' ? undefined : boxedShape(row.field);
			if (!inner) return;
			// Recursion: the same kind as a box above points back to it rather than drawing it.
			const back = repeated(inner, above);
			if (back >= 0) {
				row.back = line[back];
				return;
			}
			// One of a kind drawn elsewhere (an API's inline schema, one of its schemas): points
			// there too, by the stricter test.
			const o = objectIn(inner);
			const elsewhere = o
				? boxes.findIndex((b) => {
						const k = objectIn(b.shape);
						return k !== undefined && (k === o || fitsIn(o, k));
					})
				: -1;
			if (elsewhere >= 0) {
				row.back = elsewhere;
				return;
			}
			if (!drawn.has(inner)) {
				row.closed = inner;
				return;
			}
			row.child = queue.length;
			queue.push([inner, row.key, { box: id, row: r }, depth + 1]);
		});
	}
	// Heights of each subtree, deepest boxes first (ids grow with depth).
	const span = new Float64Array(boxes.length);
	for (let id = boxes.length - 1; id >= 0; id--) {
		const kids = children[id];
		const below =
			kids.reduce((s, k) => s + span[k], 0)
			+ GAP_Y * Math.max(0, kids.length - 1);
		span[id] = Math.max(boxes[id].height, below);
	}
	// Top down: each box's children stacked in its span, the box centred on them.
	const spanTop = new Float64Array(boxes.length);
	for (let id = 0; id < boxes.length; id++) {
		const kids = children[id];
		const below =
			kids.reduce((s, k) => s + span[k], 0)
			+ GAP_Y * Math.max(0, kids.length - 1);
		let y = spanTop[id] + (span[id] - below) / 2;
		for (const k of kids) {
			spanTop[k] = y;
			y += span[k] + GAP_Y;
		}
		boxes[id].y = spanTop[id] + (span[id] - boxes[id].height) / 2;
	}
	return boxes;
}

/**
 * Finds where a value of the document is drawn: the boxes down to the one that lists it, and its row.
 * A list's index or a map's key stays in its box (the box stands for every item); a field's name
 * picks the row; what follows goes on in that row's own box.
 */
export function matchAt(root: Field, path: Path): StructureMatch | undefined {
	let shape = boxedShape(root);
	if (!shape) return undefined;
	const shapes: MergedShape[] = [shape];
	let row: string | undefined;
	let field: Field | undefined;
	/** The box's own index or key is taken: what follows is a field of its items. */
	let item = false;
	for (const segment of path) {
		if (row !== undefined) {
			const inner = field && boxedShape(field);
			if (!inner) break;
			shape = inner;
			shapes.push(inner);
			row = undefined;
			item = false;
		}
		const ofItems =
			!item
			&& ((shape.kind === 'list' && typeof segment === 'number')
				|| (shape.kind === 'map' && typeof segment === 'string'));
		if (ofItems) {
			item = true;
			continue;
		}
		const object = objectIn(shape);
		const next =
			typeof segment === 'string' ? object?.fields.get(segment) : undefined;
		if (!next) break;
		row = segment as string;
		field = next;
	}
	return { path: shapes, row };
}

/** Describes a box or row that matches a search, and the boxes that lead to it, from the top. */
export interface StructureMatch {
	/** Lists the shapes of the boxes from the top down to the one that holds the match. */
	path: MergedShape[];
	/** Holds the matching row's key; undefined where the box's own key matches. */
	row?: string;
}
