// Lays out the data itself as boxes: one per object or list, opened one at a time from the row that
// holds it, a reference's row leading to the object it points to. The structure's boxes stand for
// every object of a kind; these stand for one each, so a reference has one place to go.
import { structureOf, type Field } from '@arbitrary-ui/core/infer/structure';
import { isBranch } from '@arbitrary-ui/core/infer/find';
import { EACH, type Path } from '@arbitrary-ui/core/infer/aui';
import { refOf } from '@arbitrary-ui/core/infer/schema/refs';
import {
	pointerSegments,
	valueAtPointer
} from '@arbitrary-ui/core/infer/guards';
import {
	arrange,
	boxedShape,
	patternOf,
	stackRows,
	ROW_HEIGHT,
	shownRows,
	type Box,
	type LayoutExtras,
	type MergedShape,
	type Row,
	type StructureMatch
} from './structure-layout';

/** Names a place in the document by the keys and indexes that lead there. */
export type Place = (string | number)[];

/** Limits how many objects the index of references reads: enough for an API's description. */
const MAX_INDEXED = 500_000;

/**
 * Describes a document's objects and lists one at a time, each by itself: its own keys or items,
 * what they hold counted but not walked. Each object's description is made once and kept, so its
 * box keeps its identity from one layout to the next.
 */
export class DataModel {
	private readonly fields = new WeakMap<object, Field>();
	private index: Map<object, { place: Place; referrers: Place[] }> | undefined;
	readonly value: unknown;
	constructor(value: unknown) {
		this.value = value;
	}

	/** Describes one value by itself: a text, number or the like as it is; an object or list by its own keys or items. */
	fieldOf(v: unknown): Field {
		if (!isBranch(v)) return structureOf(v);
		let f = this.fields.get(v);
		if (!f) {
			f = structureOf(shallow(v));
			this.fields.set(v, f);
		}
		return f;
	}

	/** Finds the shape that stands for an object or list as a box; undefined for anything else. */
	shapeOf(v: unknown): MergedShape | undefined {
		return isBranch(v) ? boxedShape(this.fieldOf(v)) : undefined;
	}

	/**
	 * Lists the places that refer to `target` (each the object or field holding the `$ref`), in the
	 * document's order. The index is built on first use, over at most MAX_INDEXED objects.
	 */
	referrers(target: unknown): Place[] {
		this.index ??= referenceIndex(this.value);
		return (isBranch(target) && this.index.get(target)?.referrers) || [];
	}

	/**
	 * Lists every object something refers to, where it is and how many places do, the most
	 * referred to first, then by name: where a reader may start the diagram.
	 */
	targets(): RefTargetPlace[] {
		this.index ??= referenceIndex(this.value);
		return [...this.index.values()]
			.map((t) => ({
				place: t.place,
				name: placeName(t.place) ?? '$',
				count: t.referrers.length
			}))
			.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
	}
}

/** Names an object something refers to, where it is, and how many places refer to it. */
export interface RefTargetPlace {
	place: Place;
	name: string;
	count: number;
}

/** Copies an object or list with what it holds emptied: its keys and items counted, nothing below them walked. */
function shallow(v: object): unknown {
	const empty = (c: unknown) => {
		if (Array.isArray(c)) return [];
		return isBranch(c) ? {} : c;
	};
	return Array.isArray(v)
		? v.map(empty)
		: Object.fromEntries(Object.entries(v).map(([k, c]) => [k, empty(c)]));
}

/** Finds the reference a value is: a `$ref` text in a `$ref` field, or an object that is only a reference. */
function referenceIn(key: string, v: unknown): string | undefined {
	if (key === '$ref' && typeof v === 'string') return v;
	return refOf(v);
}

/** Resolves a JSON Pointer reference in `root` to the place it names and what is there; undefined where it names none. */
function resolve(
	root: unknown,
	ref: string
): { place: Place; value: unknown } | undefined {
	const segments = pointerSegments(ref);
	const hit = segments && valueAtPointer(root, segments);
	return hit && segments ? { place: segments, value: hit.value } : undefined;
}

/** Maps each object a JSON Pointer reference points to, to where it is and the places that refer to it. */
function referenceIndex(
	root: unknown
): Map<object, { place: Place; referrers: Place[] }> {
	const index = new Map<object, { place: Place; referrers: Place[] }>();
	const stack: [unknown, Place][] = [[root, []]];
	let budget = MAX_INDEXED;
	while (stack.length && budget-- > 0) {
		const [v, place] = stack.pop()!;
		if (!isBranch(v)) continue;
		const ref = refOf(v);
		const to = ref === undefined ? undefined : resolve(root, ref);
		if (to && isBranch(to.value)) {
			const entry = index.get(to.value) ?? { place: to.place, referrers: [] };
			entry.referrers.push(place);
			index.set(to.value, entry);
			continue;
		}
		const entries = Array.isArray(v)
			? v.map((c, i): [number, unknown] => [i, c])
			: Object.entries(v);
		// Pushed last first, so places come out in the document's order.
		for (let i = entries.length - 1; i >= 0; i--)
			stack.push([entries[i][1], [...place, entries[i][0]]]);
	}
	return index;
}

/** Finds the value at a place, or undefined where the document has none. */
export function valueAtPlace(root: unknown, place: Place): unknown {
	let at = root;
	for (const s of place) {
		if (!isBranch(at) || !Object.hasOwn(at, s)) return undefined;
		at = (at as Record<string | number, unknown>)[s];
	}
	return at;
}

/**
 * Writes a place, or a pattern of places, for the reader: its keys joined by ›, as the
 * preview's breadcrumbs, `…` where a pattern takes any key or index. Not in an option's notation.
 */
export function placeLabel(place: Path): string {
	return place.map((s) => (s === EACH ? '…' : String(s))).join(' › ');
}

/** Gathers places that share a pattern: what they are, and each by what tells it apart. */
export interface PlaceGroup {
	/** Holds the pattern they share, written for a reader; empty for the places alone in theirs. */
	label: string;
	/** Lists them, each named by the keys the pattern leaves open (`/orders` for paths › … › get). */
	places: { place: Place; label: string }[];
}

/**
 * Groups places by the pattern each stands in, as drawn in the structure (`root`), the biggest
 * group first: the 179 response schemas that refer to one type are one group, each named by its
 * path, rather than 179 lines that differ near their ends.
 */
export function groupPlaces(root: Field, places: Place[]): PlaceGroup[] {
	const groups = new Map<string, PlaceGroup>();
	for (const place of places) {
		const pattern = patternOf(root, place) ?? place;
		const label = placeLabel(pattern);
		const open = place.filter((_, i) => pattern[i] === EACH);
		const group = groups.get(label) ?? { label, places: [] };
		group.places.push({
			place,
			label: open.length ? placeLabel(open) : (placeName(place) ?? '$')
		});
		groups.set(label, group);
	}
	// A place alone in its pattern needs no heading: those go last, together, each said in full.
	const shared = [...groups.values()].filter((g) => g.places.length > 1);
	const alone = [...groups.values()]
		.filter((g) => g.places.length === 1)
		.map((g) => ({ ...g.places[0], label: placeLabel(g.places[0].place) }));
	shared.sort((a, b) => b.places.length - a.places.length);
	return alone.length ? [...shared, { label: '', places: alone }] : shared;
}

/** Names a place briefly: its last key, a list's item as its list's key and index. */
export function placeName(place: Place): string | undefined {
	const last = place.at(-1);
	if (typeof last !== 'number') return last;
	const list = place.at(-2);
	return list === undefined ? `[${last}]` : `${list}[${last}]`;
}

/**
 * Picks the boxes to draw at first: the one at `start` (the top unless the reader picked another),
 * and what its rows hold where they are few, so a small object opens on more than one box and a
 * large one alone.
 */
export function firstDataShapes(
	model: DataModel,
	start: Place = []
): Set<MergedShape> {
	const v = valueAtPlace(model.value, start);
	const top = model.shapeOf(v);
	if (!top) return new Set();
	// Counted before any is described: a list of 100,000 rows would otherwise describe each one.
	const branches = Object.values(v as Record<string, unknown>).filter(isBranch);
	if (branches.length > FIRST_CHILDREN) return new Set([top]);
	return new Set([top, ...branches.map((c) => model.shapeOf(c)!)]);
}
/** Limits how many boxes the top one opens with: more, and it starts alone. */
const FIRST_CHILDREN = 6;

/** Says what the data's boxes are drawn from: the boxes rows open, those "used by" opened, and where it starts. */
export interface DataDrawing {
	drawn: Pick<ReadonlySet<MergedShape>, 'has'>;
	allRows?: Pick<ReadonlySet<MergedShape>, 'has'>;
	/** Lists rows shown past a box's first ones, by key. */
	alsoRows?: ReadonlyMap<MergedShape, ReadonlySet<string>>;
	usedBy?: ReadonlyMap<MergedShape, readonly Place[]>;
	/** Names the object the first box draws: the top unless the reader picked another. */
	start?: Place;
	chips?: LayoutExtras['chips'];
}

/**
 * Lays out the data's boxes: the one at `start`, each box a row opens (`drawn`), each place a box's
 * "used by" opened (`usedBy`, by the box's shape). An object reached twice (two references to it)
 * is drawn once: the later row points back to it.
 */
export function layOutData(
	model: DataModel,
	{
		drawn,
		allRows = new Set(),
		alsoRows = new Map(),
		usedBy = new Map(),
		start = [],
		chips
	}: DataDrawing
): Box[] {
	const boxes: Box[] = [];
	const children: number[][] = [];
	const first = valueAtPlace(model.value, start);
	const top = model.shapeOf(first);
	if (!top) return boxes;
	/** Holds the box each shape is drawn as, from when it is queued. */
	const placed = new Map<MergedShape, number>([[top, 0]]);
	type Queued = {
		value: unknown;
		place: Place;
		key?: string;
		from?: Box['from'];
		usedBy?: boolean;
	};
	const queue: Queued[] = [
		{ value: first, place: start, key: placeName(start) }
	];
	const enqueue = (q: Queued) => {
		placed.set(model.shapeOf(q.value)!, queue.length);
		queue.push(q);
	};
	for (let id = 0; id < queue.length; id++) {
		const { value, place, key, from, usedBy: refersHere } = queue[id];
		const shape = model.shapeOf(value)!;
		const entries: [string | number, unknown][] = Array.isArray(value)
			? value.map((c, i): [number, unknown] => [i, c])
			: Object.entries(value as object);
		const shown = shownRows(entries, allRows.has(shape), alsoRows.get(shape));
		const rows: Row[] = shown.map(([k, c]) => ({
			key: String(k),
			field: model.fieldOf(c),
			top: 0,
			height: ROW_HEIGHT
		}));
		const box: Box = {
			id,
			key,
			shape,
			over: 1,
			rows,
			hidden: entries.length - shown.length,
			x: 0,
			y: 0,
			height: 0,
			from,
			place,
			...(refersHere && { usedBy: true })
		};
		boxes.push(box);
		stackRows(boxes, box, chips);
		children.push([]);
		if (from) children[from.box].push(id);
		rows.forEach((row, r) => {
			const [k, c] = shown[r];
			let next = { value: c, place: [...place, k] };
			const ref = referenceIn(row.key, c);
			if (ref !== undefined) {
				const to = resolve(model.value, ref);
				row.target = {
					name: (to && placeName(to.place)) ?? ref,
					place: to?.place
				};
				if (!to) return;
				next = to;
			}
			const inner = model.shapeOf(next.value);
			if (!inner) return;
			const there = placed.get(inner);
			if (there !== undefined) row.back = there;
			else if (!drawn.has(inner)) row.closed = inner;
			else {
				row.child = queue.length;
				enqueue({
					...next,
					key: ref === undefined ? placeName(next.place) : row.target!.name,
					from: { box: id, row: r }
				});
			}
		});
		// What refers here, opened beside it from its header.
		for (const p of usedBy.get(shape) ?? []) {
			const at = valueAtPlace(model.value, p);
			const s = model.shapeOf(at);
			if (!s || placed.has(s)) continue;
			enqueue({
				value: at,
				place: p,
				key: placeName(p),
				from: { box: id, row: -1 },
				usedBy: true
			});
		}
	}
	return arrange(boxes, children);
}

/**
 * Finds where the data's boxes draw a place: the boxes from the first (at `start`) down to the one
 * that lists it (the shapes of the objects on the way), and its row. As `matchAt` does for the
 * structure. Undefined for a place outside what the boxes start from.
 */
export function dataMatchAt(
	model: DataModel,
	path: readonly (string | number)[],
	start: Place = []
): StructureMatch | undefined {
	if (start.some((s, i) => String(path[i]) !== String(s))) return undefined;
	let v = valueAtPlace(model.value, start);
	const top = model.shapeOf(v);
	if (!top) return undefined;
	const shapes: MergedShape[] = [top];
	const through: string[] = [];
	let row: string | undefined;
	for (const segment of path.slice(start.length)) {
		if (row !== undefined) {
			v = (v as Record<string, unknown>)[row];
			const s = model.shapeOf(v);
			if (!s) break;
			shapes.push(s);
			through.push(row);
			row = undefined;
		}
		if (!isBranch(v) || !Object.hasOwn(v, segment)) break;
		row = String(segment);
	}
	return { path: shapes, through, row };
}
