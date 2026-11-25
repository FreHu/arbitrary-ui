import { EACH, type Path } from '@arbitrary-ui/core/infer/hints';
import { isBranch } from '@arbitrary-ui/core/infer/find';
import {
	isPlainObject,
	pointerSegments,
	valueAtPointer
} from '@arbitrary-ui/core/infer/guards';
import { titleOf } from '@arbitrary-ui/core/infer/shape';
import { isDateText } from '@arbitrary-ui/core/infer/date-text';
import type { Tone } from '@arbitrary-ui/core/infer/values';
import {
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
	/** Marks a box placed below its parent, its only child, rather than in the column to its right. */
	below?: boolean;
	/** Names the form of a `oneOf` this box stands for, drawn because no value takes it: its rows are the form's fields. */
	form?: string;
	/** Holds the one place in the document a box of the data draws; unset in the structure, whose boxes stand for many. */
	place?: (string | number)[];
	/** Marks a box of the data drawn because it refers to its parent: opened from the parent's "used by", its line from the parent's header. */
	usedBy?: boolean;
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
	/**
	 * Holds the pattern of the references its values are (`$ref`'s own, or an object, list or map of
	 * objects that hold nothing else): it points where they do, its objects drawn as no box.
	 */
	refs?: Path;
	/**
	 * Names, in the data, what the row's one reference points to, and where: unset `place` for a
	 * reference to another file or to a place the document doesn't have.
	 */
	target?: { name: string; place?: (string | number)[] };
	/** Marks a field the box's place should hold (its schema names it) that no object there has. */
	absent?: boolean;
	/** Places it in its box: its top, from the box's, and its height, more where chips wrap below it. */
	top: number;
	height: number;
	/** Lists the values it shows as chips, and whether they take lines of their own below its name. */
	chips?: readonly ChipSpec[];
	chipsBelow?: boolean;
}

/** Stands for the values of a field no object has: none. */
const NO_FIELD: Field = {
	count: 0,
	values: { string: 0, number: 0, boolean: 0, null: 0 }
};

/** Makes the shape a `oneOf` form no value takes is drawn as: an object of its fields, none of them held. */
const formShape = (fields: readonly string[]): ObjectShape => ({
	kind: 'object',
	count: 0,
	fields: new Map(fields.map((k) => [k, NO_FIELD]))
});

export type MergedShape = ObjectShape | ListShape | MapShape;

/** Limits the boxes drawn at first: whole levels from the top while they come to no more than this. */
const FIRST_BOXES = 30;

export const BOX_WIDTH = 340;
/** Sets a row's height, of one line: a row of chips that wrap adds CHIP_LINE for each line below. */
export const ROW_HEIGHT = 28;
export const HEADER_HEIGHT = 34;
/** Leaves room between columns for a line to turn its corners. */
const GAP_X = 96;
const GAP_Y = 24;
/** Sets how far right of its parent a box placed below it starts: past half of it, so the line drops into it. */
const STEP = 200;
export const CHIP_LINE = 24;

/** Describes a value a row shows as a chip: the field's own few values, or those its schema allows. */
export interface ChipSpec {
	text: string;
	/** Holds its colour as the preview gives it (a tone, or a hue by number), when it has one. */
	tone?: Tone;
	/** Marks a value the schema allows that the data doesn't hold. */
	unused?: boolean;
	/** Marks a value the data holds that the schema doesn't allow. */
	stray?: boolean;
}

/** Holds what layOut draws besides the data's own: a schema's, and chips that size their rows. */
export interface LayoutExtras {
	/**
	 * Names the fields a box's place should hold that no object there has, by the box's pattern (a
	 * schema's, laid over the data): each gets a row of its own after the data's.
	 */
	absent?: (pattern: Path) => readonly string[];
	/**
	 * Lists the forms of a shape's `oneOf` (a schema's) that no value takes: each is drawn beside the
	 * shape's box, from the same row, its fields as rows none has.
	 */
	forms?: (
		shape: MergedShape
	) => readonly { name: string; fields: readonly string[] }[];
	/** Lists the values a row shows as chips, by the row and its pattern (`$.orders[].status`); the row grows to fit them. */
	chips?: (
		box: Box,
		row: Row,
		pattern: Path
	) => { list: readonly ChipSpec[]; below?: boolean } | undefined;
}

// Widths a chip and a field's name are estimated at, generous so a row is never cut short: chips
// are 12px sans, medium (blocks.css), names 14px mono.
const CHIP_CHAR = 7.2;
const CHIP_PAD = 20;
const CHIP_GAP = 4;
const NAME_CHAR = 8.6;
const ROW_PAD = 12;
/** Sets where chips that wrap start: past the field's icon. */
const CHIP_INDENT = 28;
/** Leaves room on a row's first line for what follows its value: a share, a count. */
const ASIDE_ROOM = 64;

const chipWidth = (c: ChipSpec) => c.text.length * CHIP_CHAR + CHIP_PAD;

/**
 * Lays a row's chips out as the page will: after its name when they fit there, else on lines of
 * their own below it. Returns how many lines below it they take.
 */
export function chipLines(
	name: string,
	list: readonly ChipSpec[],
	/** Puts them below the name whatever they'd fit: the first line is taken by notes. */
	below = false
): number {
	const inner = BOX_WIDTH - 2 * ROW_PAD;
	const after = CHIP_INDENT + name.length * NAME_CHAR + 8;
	const all = list.reduce((w, c) => w + chipWidth(c) + CHIP_GAP, 0);
	if (name && !below && after + all <= inner - ASIDE_ROOM) return 0;
	return wrapped(list, name ? CHIP_INDENT : 0, inner - (name ? 0 : ASIDE_ROOM));
}

/** Counts the lines chips take, wrapped within `width` from `start`. */
function wrapped(list: readonly ChipSpec[], start: number, width: number) {
	let lines = 1;
	let x = start;
	for (const c of list) {
		const w = chipWidth(c);
		if (x > start && x + w > width) {
			lines++;
			x = start;
		}
		x += w + CHIP_GAP;
	}
	return lines;
}
/** Sets how many rows a box shows until opened for more. */
export const ROWS_SHOWN = 24;

/** Finds what a field holds that gets a box: its object, else its list's or map's insides. */
export function boxedShape(f: Field) {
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

/** Names the field a JSON Pointer reference is written in (OpenAPI, JSON Schema). */
const REF = '$ref';

/** Tells whether a shape's objects are each a reference alone, `{ "$ref": "#/…" }`, as every one of them. */
function refsOnly(shape: MergedShape): boolean {
	const o = objectIn(shape);
	const ref = o?.fields.get(REF);
	if (!o || !ref || o.fields.size !== 1 || ref.count !== o.count) return false;
	const v = ref.values;
	return v.string === ref.count && !ref.object && !ref.list && !ref.map;
}

/** Names a box a row may repeat: its object and the key that leads to it. */
interface Above {
	object: ObjectShape | undefined;
	key: string | undefined;
}

/**
 * Finds the recursion: the nearest of `above` (a box and those it hangs from, nearest first) that a
 * row repeats, reached by the same key and holding the same kind of object, as `children` in
 * `children` or `properties` in `properties` do. Returns its index in `above`.
 * The key is what says so: fields alike alone make guesses (Kubernetes' `matchLabels` {app, tier}
 * in its `selector`, an API's response schemas that are `$ref`s in its named schemas), and the kind
 * keeps apart a key used twice for two things (a Deployment's `spec` holding a pod's `spec`).
 */
function repeated(shape: MergedShape, key: string, above: Above[]): number {
	const o = objectIn(shape);
	if (!o) return -1;
	return above.findIndex(
		(a) => a.key === key && a.object !== undefined && sameKind(a.object, o)
	);
}

/** Lists the shapes a box's rows lead to, in order, with their keys. */
function childShapes(shape: MergedShape): [string, MergedShape][] {
	return rowsOf(shape)
		.fields.slice(0, ROWS_SHOWN)
		.flatMap(([k, f]): [string, MergedShape][] => {
			const inner = k === '' ? undefined : boxedShape(f);
			return inner ? [[k, inner]] : [];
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
	type Entry = { shape: MergedShape; key?: string; above: Above[] };
	let level: Entry[] = [{ shape: top, above: [] }];
	for (let depth = 0; level.length; depth++) {
		if (depth > 1 && drawn.size + level.length > FIRST_BOXES) break;
		for (const e of level) drawn.add(e.shape);
		level = level.flatMap((e) => {
			const above = [{ object: objectIn(e.shape), key: e.key }, ...e.above];
			return childShapes(e.shape)
				.filter(([key, s]) => !refsOnly(s) && repeated(s, key, above) < 0)
				.map(([key, shape]) => ({ shape, key, above }));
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
	alsoRows: ReadonlyMap<MergedShape, ReadonlySet<string>> = new Map(),
	{ absent, forms, chips }: LayoutExtras = {}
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
		number,
		/** Names the `oneOf` form the box stands for, drawn because no value takes it. */
		string?
	][] = [[top, undefined, undefined, 0]];
	for (let q = 0; q < queue.length; q++) {
		const [shape, key, from, depth, form] = queue[q];
		const id = boxes.length;
		const { fields, over } = rowsOf(shape);
		const also = alsoRows.get(shape);
		const shown = allRows.has(shape)
			? fields
			: fields.filter(([k], i) => i < ROWS_SHOWN || also?.has(k));
		const rows: Row[] = shown.map(([k, field]) => ({
			key: k,
			field,
			top: 0,
			height: ROW_HEIGHT,
			...(form !== undefined && { absent: true })
		}));
		const box: Box = {
			id,
			key,
			shape,
			over,
			rows,
			hidden: fields.length - shown.length,
			x: 0,
			y: 0,
			height: 0,
			from,
			...(form !== undefined && { form })
		};
		boxes.push(box);
		if (absent && form === undefined) {
			const has = new Set(fields.map(([k]) => k));
			for (const k of absent(rowPattern(boxes, box)))
				if (!has.has(k))
					rows.push({
						key: k,
						field: NO_FIELD,
						absent: true,
						top: 0,
						height: ROW_HEIGHT
					});
		}
		stackRows(boxes, box, chips);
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
		const above = line.map((b) => ({
			object: objectIn(boxes[b].shape),
			key: boxes[b].key
		}));
		rows.forEach((row, r) => {
			// A row of a list's or map's own values (key '') is the box itself, not a child.
			if (row.key === REF && row.field.values.string) {
				row.refs = rowPattern(boxes, box, row.key);
				return;
			}
			const inner = row.key === '' ? undefined : boxedShape(row.field);
			if (!inner) return;
			// Objects that are only a reference: the row points where they do.
			if (refsOnly(inner)) {
				row.refs = [
					...rowPattern(boxes, box, row.key),
					...(inner.kind === 'object' ? [] : [EACH]),
					REF
				];
				return;
			}
			// Recursion: points back to the box it repeats rather than drawing it again.
			const back = repeated(inner, row.key, above);
			if (back >= 0) {
				row.back = line[back];
				return;
			}
			if (!drawn.has(inner)) {
				row.closed = inner;
				return;
			}
			row.child = queue.length;
			queue.push([inner, row.key, { box: id, row: r }, depth + 1]);
			// The forms the schema offers here that no value takes, below it, from the same row.
			for (const f of forms?.(inner) ?? [])
				queue.push([
					formShape(f.fields),
					row.key,
					{ box: id, row: r },
					depth + 1,
					f.name
				]);
		});
	}
	return arrange(boxes, children);
}

/**
 * Places a box's rows one below the other, from below its header, and sets its height; a row with
 * chips that wrap grows by their lines, and a box with rows not shown keeps a line for its button.
 */
export function stackRows(
	boxes: Box[],
	box: Box,
	chips: LayoutExtras['chips']
): void {
	let y = HEADER_HEIGHT;
	for (const row of box.rows) {
		const made = chips?.(box, row, rowPattern(boxes, box, row.key));
		const list = made?.list;
		if (list?.length) {
			// Below the name where asked (beside notes that take the line), else where they fit.
			const lines =
				made?.below && row.key
					? chipLines(row.key, list, true)
					: chipLines(row.key, list);
			row.chips = list;
			// A row with no name (a list's own values) wraps its chips from its first line on.
			row.chipsBelow = lines > 0 && row.key !== '';
			row.height = row.key
				? ROW_HEIGHT + lines * CHIP_LINE
				: ROW_HEIGHT + (lines - 1) * CHIP_LINE;
		}
		row.top = y;
		y += row.height;
	}
	box.height = y + (box.hidden ? ROW_HEIGHT : 0);
}

/**
 * Places boxes laid out as a tree (`children` by box id, ids growing with depth): each subtree's size,
 * deepest boxes first, and where its parts sit in it:
 * - one child below its box, stepped right, so a chain of nested objects runs down a
 *   staircase rather than along one line ten boxes wide;
 * - several in a column to the right, the box centred on them.
 */
export function arrange(boxes: Box[], children: number[][]): Box[] {
	const n = boxes.length;
	const w = new Float64Array(n);
	const h = new Float64Array(n);
	/** Holds where a box sits in its own subtree, from the subtree's top. */
	const ownY = new Float64Array(n);
	/** Holds where a child's subtree sits in its parent's. */
	const atX = new Float64Array(n);
	const atY = new Float64Array(n);
	for (let id = n - 1; id >= 0; id--) {
		const kids = children[id];
		const height = boxes[id].height;
		if (kids.length === 1) {
			const k = kids[0];
			boxes[k].below = true;
			atX[k] = STEP;
			atY[k] = height + GAP_Y;
			w[id] = Math.max(BOX_WIDTH, STEP + w[k]);
			h[id] = height + GAP_Y + h[k];
			continue;
		}
		const stack =
			kids.reduce((s, k) => s + h[k], 0) + GAP_Y * Math.max(0, kids.length - 1);
		h[id] = Math.max(height, stack);
		ownY[id] = (h[id] - height) / 2;
		let y = (h[id] - stack) / 2;
		for (const k of kids) {
			atX[k] = BOX_WIDTH + GAP_X;
			atY[k] = y;
			y += h[k] + GAP_Y;
		}
		w[id] =
			BOX_WIDTH
			+ (kids.length ? GAP_X + Math.max(...kids.map((k) => w[k])) : 0);
	}
	// Top down: each subtree where its parent put it.
	const subLeft = new Float64Array(n);
	const subTop = new Float64Array(n);
	for (let id = 0; id < n; id++) {
		boxes[id].x = subLeft[id];
		boxes[id].y = subTop[id] + ownY[id];
		for (const k of children[id]) {
			subLeft[k] = subLeft[id] + atX[k];
			subTop[k] = subTop[id] + atY[k];
		}
	}
	return boxes;
}

/**
 * Finds where a value of the document is drawn: the boxes down to the one that lists it, and its row.
 * A list's index or a map's key stays in its box (the box stands for every item); a field's name
 * picks the row; what follows goes on in that row's own box.
 */
export function matchAt(
	root: Field,
	path: Path
): (StructureMatch & { pattern: Path }) | undefined {
	let shape = boxedShape(root);
	if (!shape) return undefined;
	const shapes: MergedShape[] = [shape];
	let row: string | undefined;
	let field: Field | undefined;
	/** The box's own index or key is taken: what follows is a field of its items. */
	let item = false;
	const pattern: Path[number][] = [];
	for (const segment of path) {
		if (row !== undefined) {
			const inner = field && boxedShape(field);
			if (!inner) break;
			shape = inner;
			shapes.push(inner);
			row = undefined;
			item = false;
		}
		// An index as a number, or as the text of one (a schema check's paths are text).
		const ofItems =
			!item
			&& ((shape.kind === 'list' && /^\d+$/.test(String(segment)))
				|| (shape.kind === 'map' && typeof segment === 'string'));
		if (ofItems) {
			item = true;
			pattern.push(EACH);
			continue;
		}
		const object = objectIn(shape);
		const next =
			typeof segment === 'string' ? object?.fields.get(segment) : undefined;
		if (!next) break;
		row = segment as string;
		field = next;
		pattern.push(segment);
	}
	return { path: shapes, row, pattern };
}

/**
 * Finds the pattern a place in the document stands in, as the structure draws it: its field names,
 * with EACH for a list's index or a map's key, `$.paths[*].get` for "/orders"'s get. Undefined
 * where the structure doesn't reach the whole place.
 */
export function patternOf(root: Field, place: Path): Path | undefined {
	const m = matchAt(root, place);
	return m && m.pattern.length === place.length ? m.pattern : undefined;
}

/**
 * Finds the shape that draws a matched value as a box: the one its row leads to, or, matched at a box
 * itself (a list's item), that box's. Undefined for a value no box draws (text, a number).
 */
export function shapeOfMatch(m: StructureMatch): MergedShape | undefined {
	const last = m.path.at(-1);
	if (!last || m.row === undefined) return last;
	const field = objectIn(last)?.fields.get(m.row);
	return field && boxedShape(field);
}

/** Describes a box or row that matches a search, and the boxes that lead to it, from the top. */
export interface StructureMatch {
	/** Lists the shapes of the boxes from the top down to the one that holds the match. */
	path: MergedShape[];
	/** Holds the matching row's key; undefined where the box's own key matches. */
	row?: string;
}

/** Lists `shape` and every shape below it, each once: what Expand all draws and Collapse all puts away. */
export function shapesUnder(shape: MergedShape): MergedShape[] {
	const seen = new Set<MergedShape>([shape]);
	const todo = [shape];
	while (todo.length)
		for (const [k, f] of rowsOf(todo.pop()!).fields) {
			const inner = k === '' ? undefined : boxedShape(f);
			if (inner && !seen.has(inner)) {
				seen.add(inner);
				todo.push(inner);
			}
		}
	return [...seen];
}

/**
 * Builds the pattern a box's row stands for, as a hint writes it (`$.orders[].status`): the keys from the
 * top, with EACH for a list's items or a map's values. A row with no key (a list of plain values)
 * stands for its box's items; undefined `row` for the box's own place.
 */
export function rowPattern(boxes: Box[], box: Box, row?: string): Path {
	// A box of the data draws one place: its rows are that place's own keys.
	if (box.place) return row ? [...box.place, row] : box.place;
	const path: (string | number)[] = [];
	for (let b: Box | undefined = box; b;) {
		if (b.shape.kind !== 'object') path.unshift(EACH);
		if (b.key !== undefined) path.unshift(b.key);
		b = b.from && boxes[b.from.box];
	}
	if (row) path.push(row);
	return path;
}

/** Lists the keys of `v` a pattern's segment takes, in order: every one for EACH, else that one if it is there. */
function keysAt(v: object, segment: Path[number]): (string | number)[] {
	if (segment === EACH)
		return Array.isArray(v) ? Array.from(v.keys()) : Object.keys(v);
	if (!Object.hasOwn(v, segment)) return [];
	return [Array.isArray(v) ? Number(segment) : segment];
}

/**
 * Walks the places in `value`, in the document's order, that `pattern` matches (EACH taking any
 * item or key), each with its value: the values a row stands for.
 */
export function* placesOf(
	value: unknown,
	pattern: Path
): Generator<{ path: (string | number)[]; value: unknown }> {
	const path: (string | number)[] = [];
	function* walk(
		v: unknown,
		i: number
	): Generator<{ path: (string | number)[]; value: unknown }> {
		if (i === pattern.length) {
			yield { path: [...path], value: v };
			return;
		}
		if (!isBranch(v)) return;
		for (const k of keysAt(v, pattern[i])) {
			path.push(k);
			yield* walk((v as Record<string | number, unknown>)[k], i + 1);
			path.pop();
		}
	}
	yield* walk(value, 0);
}

/** Finds the first place in `value` that `pattern` matches: where a row's values start. Undefined where none does. */
export function firstPlace(value: unknown, pattern: Path): Path | undefined {
	for (const p of placesOf(value, pattern)) return p.path;
	return undefined;
}

/**
 * Collects the objects a box of the structure stands for, in the document's order, as rows of a table:
 * each place its pattern matches that holds an object, and the objects in each list it matches.
 * Every one, not the structure's sample.
 *
 * Objects merged from many lists lose where they hung, so each row starts with a column per list
 * the pattern steps through, naming the parent it sits under there: the parent's title, a map's
 * key, or its position. A column is named by the list's key (`topName` for the document's own
 * list), and left out where every row has the same parent or an object has a field of that name.
 * Without such columns the rows are the document's own objects; with them, shallow copies.
 * `titleAt` gives the field a `title` hint names for a list's items, by the list's pattern.
 */
export function objectsUnder(
	value: unknown,
	pattern: Path,
	topName: string,
	titleAt: (list: Path) => string | undefined = () => undefined
): Record<string, unknown>[] {
	// The pattern's last EACH, when it ends on one, takes the objects themselves: no parent.
	const levels = pattern.flatMap((s, i) =>
		s === EACH && i < pattern.length - 1 ? [i] : []
	);
	const names = numbered(
		levels.map((i) => {
			const key = pattern[i - 1];
			return typeof key === 'string' && key !== '' ? key : topName;
		})
	);
	const titleFields = levels.map((i) => titleAt(pattern.slice(0, i)));
	const found: { object: Record<string, unknown>; parents: string[] }[] = [];
	for (const { path, value: v } of placesOf(value, pattern)) {
		const parents = levels.map((i, j) =>
			parentLabel(value, path, i, titleFields[j])
		);
		if (isPlainObject(v)) found.push({ object: v, parents });
		else if (Array.isArray(v))
			for (const item of v)
				if (isPlainObject(item)) found.push({ object: item, parents });
	}
	const kept = names.flatMap((name, j) =>
		new Set(found.map((f) => f.parents[j])).size > 1
		&& !found.some((f) => Object.hasOwn(f.object, name))
			? [j]
			: []
	);
	if (!kept.length) return found.map((f) => f.object);
	return found.map(({ object, parents }) => ({
		...Object.fromEntries(kept.map((j) => [names[j], parents[j]])),
		...object
	}));
}

/** Numbers names that repeat, as a tree's `children` at each level does: `children 1`, `children 2`. */
function numbered(names: string[]): string[] {
	const seen = new Map<string, number>();
	const repeats = new Set(names.filter((n, i) => names.indexOf(n) !== i));
	return names.map((n) => {
		if (!repeats.has(n)) return n;
		const k = (seen.get(n) ?? 0) + 1;
		seen.set(n, k);
		return `${n} ${k}`;
	});
}

/** Limits a text that can name a parent: past it, it's a description, not a name. */
const MAX_NAME_LENGTH = 40;

/**
 * Names the parent at a place's step `i`, an EACH: a map's key as it is; a list's item by the field a
 * `title` hint names, else its title, else its first short text that isn't a date (a commit's
 * `sha`), else its position, counted from 1.
 */
function parentLabel(
	root: unknown,
	path: (string | number)[],
	i: number,
	titleField: string | undefined
): string {
	const key = path[i];
	if (typeof key === 'string') return key;
	let item: unknown = root;
	for (const k of path.slice(0, i + 1))
		item = (item as Record<string | number, unknown>)[k];
	if (!isPlainObject(item)) return `#${key + 1}`;
	const short = Object.values(item).find(
		(v): v is string =>
			typeof v === 'string'
			&& v.trim() !== ''
			&& v.length <= MAX_NAME_LENGTH
			&& !isDateText(v)
	);
	return titleOf(item, titleField) ?? short ?? `#${key + 1}`;
}

/** Describes a box (or a row of one) that references point to. */
export interface RefTarget {
	/** Runs the way to it from the top; `row` set where it is a plain field's row. */
	match: StructureMatch;
	/** Names it by the key that leads there: `schemas` for "#/components/schemas/Order". */
	name: string;
	/** Counts the references that point there. */
	count: number;
}
/** Describes where a row's references point: the boxes that draw their targets, most pointed at first. */
export interface RefTargets {
	to: RefTarget[];
	/** Counts the references to other files, or to places the document doesn't have. */
	outside: number;
}
/** Limits how many of a row's references are resolved: enough to name where they go. */
const MAX_REFS = 5000;

/**
 * Resolves a `$ref` row's references (JSON Pointers, "#/components/schemas/Order") to the boxes
 * that draw their targets. Undefined where the row holds no reference.
 */
export function refTargets(
	value: unknown,
	root: Field,
	pattern: Path
): RefTargets | undefined {
	const to = new Map<MergedShape, Map<string, RefTarget>>();
	let outside = 0;
	let seen = 0;
	for (const p of placesOf(value, pattern)) {
		if (typeof p.value !== 'string') continue;
		if (++seen > MAX_REFS) break;
		const segments = pointerSegments(p.value);
		const hit = segments && valueAtPointer(value, segments);
		const found = hit && segments && matchAt(root, segments);
		if (!found || !segments) {
			outside++;
			continue;
		}
		// A field that holds a box points to that box; a map's value or list's item to the box that
		// stands for them all; a plain field to its row.
		const inner = shapeOfMatch(found);
		const match: StructureMatch =
			found.row !== undefined && inner && inner !== found.path.at(-1)
				? { path: [...found.path, inner] }
				: found;
		const name = found.row ?? String(segments.at(-2) ?? '$');
		const box = match.path.at(-1)!;
		const key = `${match.row ?? ''}`;
		const at = to.get(box)?.get(key);
		if (at) at.count++;
		else
			to.set(
				box,
				(to.get(box) ?? new Map()).set(key, { match, name, count: 1 })
			);
	}
	if (!seen) return undefined;
	const all = [...to.values()].flatMap((m) => [...m.values()]);
	return { to: all.sort((a, b) => b.count - a.count), outside };
}
