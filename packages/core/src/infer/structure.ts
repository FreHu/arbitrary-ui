/**
 * Builds a document's structure with every list's items merged: one box per kind of object, not per
 * object. A list of 100,000 orders is one shape that says which fields its items have, how many
 * of them fill each, and what the values look like. So the structure's size follows how
 * complex the document is, not how much data it holds.
 *
 * Works in one pass over the document with a stack, not by recursion: depth costs nothing.
 */
import { isDateText } from './values/date-text';
import { isBranch } from './find';
import { sampleSize } from './sample.svelte';

/** Describes what an object, list or map holds, merged over every place it occurs. */
export type MergedShape = ObjectShape | ListShape | MapShape;

interface ShapeBase {
	/** Counts the objects, lists or maps merged into this shape. */
	count: number;
}

export interface ObjectShape extends ShapeBase {
	kind: 'object';
	/** Lists the fields in the order first seen. */
	fields: Map<string, Field>;
}

export interface ListShape extends ShapeBase {
	kind: 'list';
	/** Counts the items in all, over every list merged. */
	items: number;
	/** Counts the items walked: at most `sampleSize()` over every list merged. */
	read: number;
	/** Holds the shortest and longest list. */
	minLength: number;
	maxLength: number;
	/** Describes what the items are. */
	item: Field;
}

/**
 * Describes an object used as a dictionary: many keys, each holding the same kind of thing
 * (`{"user-1": {...}, "user-2": {...}}`, OpenAPI's `paths`). Its keys aren't fields.
 */
export interface MapShape extends ShapeBase {
	kind: 'map';
	/** Counts the keys in all, over every map merged. */
	keys: number;
	/** Counts the values walked: at most `sampleSize()` over every map merged. */
	read: number;
	/** Holds a few of its keys, for the reader to recognize it by. */
	sampleKeys: string[];
	value: Field;
}

/** Describes one field of an object (or a list's items, or a map's values), merged over every place. */
export interface Field {
	/** Counts the places that hold it. */
	count: number;
	/** Counts the values that aren't objects or lists, by type. */
	values: ValueStats;
	/** Holds the shapes of the objects, lists and maps it holds. */
	object?: ObjectShape;
	list?: ListShape;
	map?: MapShape;
}

export interface ValueStats {
	string: number;
	number: number;
	boolean: number;
	null: number;
	/** Holds the smallest and largest number, an integer past 2^53 as a bigint. */
	min?: number | bigint;
	max?: number | bigint;
	/** Holds the shortest and longest text, in characters. */
	minLength?: number;
	maxLength?: number;
	/** Counts each text or number seen, with how often, until there are more than `TOP_LIMIT`. */
	top?: Map<string, number>;
	/** Marks that there are more different values than `top` keeps. */
	many?: boolean;
	/** Marks that every text is a date or a date and time, as ISO 8601 or Microsoft's `/Date(ms)/` writes it. */
	dates?: boolean;
	/**
	 * Holds the first value that isn't null, with the object or list it sits in: what the viewer reads its
	 * kind from, as it reads a field's (a currency beside an amount makes it money). Not a copy.
	 */
	sample?: { value: unknown; parent: unknown };
}

/** Limits the different values counted per field; past it, only that there are more is kept. */
const TOP_LIMIT = 200;
/** An object with more keys than this, mostly holding objects or lists, is a map. */
const MAP_KEYS = 32;
/** Sets the share of a map's values that are objects or lists. */
const MAP_SHARE = 0.8;

const newStats = (): ValueStats => ({
	string: 0,
	number: 0,
	boolean: 0,
	null: 0,
	top: new Map()
});
const newField = (): Field => ({ count: 0, values: newStats() });

/**
 * Widens the range to take `min` and `max` in: compared as they are, so integers past 2^53 stay
 * exact and two of them stay apart. NaN has no place in a range.
 */
function widenRange(
	s: ValueStats,
	min: number | bigint | undefined,
	max: number | bigint | undefined
) {
	if (min !== undefined && !Number.isNaN(min))
		if (s.min === undefined || min < s.min) s.min = min;
	if (max !== undefined && !Number.isNaN(max))
		if (s.max === undefined || max > s.max) s.max = max;
}

function noteValue(s: ValueStats, v: unknown, parent: unknown) {
	if (v !== null && v !== undefined) s.sample ??= { value: v, parent };
	let text: string;
	if (typeof v === 'string' || v instanceof Date) {
		text = typeof v === 'string' ? v : v.toISOString();
		s.dates = (s.string === 0 || s.dates === true) && isDateText(text);
		s.string++;
		s.minLength = Math.min(s.minLength ?? Infinity, text.length);
		s.maxLength = Math.max(s.maxLength ?? 0, text.length);
	} else if (typeof v === 'number' || typeof v === 'bigint') {
		s.number++;
		widenRange(s, v, v);
		text = String(v);
	} else if (typeof v === 'boolean') {
		s.boolean++;
		text = String(v);
	} else {
		s.null++;
		return;
	}
	if (!s.top) return;
	const seen = s.top.get(text);
	if (seen !== undefined) s.top.set(text, seen + 1);
	else if (s.top.size < TOP_LIMIT) s.top.set(text, 1);
	else {
		s.many = true;
		s.top = undefined;
	}
}

function isMap(o: object): boolean {
	const values = Object.values(o);
	if (values.length <= MAP_KEYS) return false;
	let branches = 0;
	for (const v of values) if (isBranch(v)) branches++;
	return branches >= values.length * MAP_SHARE;
}

/** Puts `v` into `field`, and returns the shape its insides go into, if it has any. */
function place(
	field: Field,
	v: unknown,
	parent?: unknown
): [MergedShape, object] | undefined {
	field.count++;
	if (!isBranch(v)) {
		noteValue(field.values, v, parent);
		return undefined;
	}
	if (Array.isArray(v)) {
		const list = (field.list ??= {
			kind: 'list',
			count: 0,
			items: 0,
			read: 0,
			minLength: Infinity,
			maxLength: 0,
			item: newField()
		});
		return [list, v];
	}
	if (isMap(v)) {
		const map = (field.map ??= {
			kind: 'map',
			count: 0,
			keys: 0,
			read: 0,
			sampleKeys: [],
			value: newField()
		});
		return [map, v];
	}
	const object = (field.object ??= {
		kind: 'object',
		count: 0,
		fields: new Map()
	});
	return [object, v];
}

/** Builds the document's structure, rooted in a field that holds the document once. */
export function structureOf(value: unknown): Field {
	const root = newField();
	const limit = sampleSize();
	const todo: [MergedShape, object][] = [];
	const first = place(root, value);
	if (first) todo.push(first);
	const children: [MergedShape, object][] = [];
	while (todo.length) {
		const [shape, v] = todo.pop()!;
		shape.count++;
		const into = (field: Field, child: unknown) => {
			const next = place(field, child, v);
			if (next) children.push(next);
		};
		if (shape.kind === 'list') {
			const list = v as unknown[];
			shape.items += list.length;
			shape.minLength = Math.min(shape.minLength, list.length);
			shape.maxLength = Math.max(shape.maxLength, list.length);
			const take = Math.min(list.length, limit - shape.read);
			shape.read += take;
			for (let i = 0; i < take; i++) into(shape.item, list[i]);
		} else if (shape.kind === 'map') {
			const keys = Object.keys(v);
			shape.keys += keys.length;
			const take = Math.min(keys.length, limit - shape.read);
			shape.read += take;
			for (let i = 0; i < take; i++) {
				const k = keys[i];
				if (shape.sampleKeys.length < 5) shape.sampleKeys.push(k);
				into(shape.value, (v as Record<string, unknown>)[k]);
			}
		} else {
			for (const [k, child] of Object.entries(v)) {
				let field = shape.fields.get(k);
				if (!field) shape.fields.set(k, (field = newField()));
				into(field, child);
			}
		}
		// Last first onto the stack, so they come off in the document's order: fields are listed
		// in the order first seen.
		while (children.length) todo.push(children.pop()!);
	}
	foldSparseObjects(root);
	return root;
}

/** Tells whether some list or map in the structure was walked only in part (see sampleSize). */
export function readInPart(root: Field): boolean {
	for (const f of fieldsOf(root))
		if (
			(f.list && f.list.read < f.list.items)
			|| (f.map && f.map.read < f.map.keys)
		)
			return true;
	return false;
}

/** Yields every field in the structure once. */
function* fieldsOf(root: Field): Generator<Field> {
	const todo: Field[] = [root];
	while (todo.length) {
		const f = todo.pop()!;
		yield f;
		if (f.object) todo.push(...f.object.fields.values());
		if (f.list) todo.push(f.list.item);
		if (f.map) todo.push(f.map.value);
	}
}

/** Sets what share of the smaller shape's fields the larger must have, and at least how many. */
const SAME_KIND_OVERLAP = 0.8;
const SAME_KIND_SHARED = 2;

/**
 * Decides whether two object shapes are the same kind of object: most of the smaller one's fields are in
 * the other (a schema inside a schema, a tree node among its children).
 */
export function sameKind(a: ObjectShape, b: ObjectShape): boolean {
	const [small, big] =
		a.fields.size <= b.fields.size
			? [a.fields, b.fields]
			: [b.fields, a.fields];
	if (small.size < SAME_KIND_SHARED) return false;
	let shared = 0;
	for (const k of small.keys()) if (big.has(k)) shared++;
	return shared >= SAME_KIND_SHARED && shared >= small.size * SAME_KIND_OVERLAP;
}

/**
 * Merged objects can turn out to be a map only together: each OpenAPI schema's `properties` has
 * a few keys, but over a thousand schemas they are thousands of names, each in a few of them.
 * An object shape of many fields, each held by few of its objects and mostly holding objects or
 * lists, is folded into a map. Top down, so a fold's merged insides are looked at in turn.
 */
function foldSparseObjects(root: Field): boolean {
	let folded = false;
	for (const f of fieldsOf(root)) {
		const o = f.object;
		if (o && isSparse(o)) {
			folded = true;
			const map: MapShape = {
				kind: 'map',
				count: o.count,
				keys: 0,
				read: 0,
				sampleKeys: [],
				value: newField()
			};
			for (const [k, field] of o.fields) {
				map.keys += field.count;
				map.read += field.count;
				if (map.sampleKeys.length < 5) map.sampleKeys.push(k);
				mergeField(map.value, field);
			}
			f.object = undefined;
			mergeField(f, {
				count: 0,
				values: newStats(),
				map
			});
		}
	}
	return folded;
}

/** Fields held by at most this share of their objects, on average, make a shape sparse. */
const SPARSE_FILL = 0.25;

function isSparse(o: ObjectShape): boolean {
	if (o.fields.size <= MAP_KEYS || o.count < 2) return false;
	let filled = 0;
	let branches = 0;
	for (const f of o.fields.values()) {
		filled += f.count;
		if (f.object || f.list || f.map) branches++;
	}
	return (
		filled / (o.fields.size * o.count) <= SPARSE_FILL
		&& branches >= o.fields.size * MAP_SHARE
	);
}

function mergeStats(a: ValueStats, b: ValueStats) {
	a.sample ??= b.sample;
	a.string += b.string;
	a.number += b.number;
	a.boolean += b.boolean;
	a.null += b.null;
	widenRange(a, b.min, b.max);
	if (b.minLength !== undefined)
		a.minLength = Math.min(a.minLength ?? Infinity, b.minLength);
	if (b.maxLength !== undefined)
		a.maxLength = Math.max(a.maxLength ?? 0, b.maxLength);
	if (b.string) a.dates = (a.string === b.string || !!a.dates) && !!b.dates;
	if (!a.top || !b.top || b.many) {
		a.many ||= b.many || (!!b.top && !a.top);
		a.top = undefined;
		return;
	}
	for (const [k, n] of b.top) a.top.set(k, (a.top.get(k) ?? 0) + n);
	if (a.top.size > TOP_LIMIT) {
		a.many = true;
		a.top = undefined;
	}
}

type Pairs = [Field, Field][];

/** Merges `b` into `a`, field by field, with a stack rather than recursion. */
function mergeField(a: Field, b: Field) {
	const todo: Pairs = [[a, b]];
	// A merge takes over the other side's shapes where this side has none, so the two can share
	// them: each field is merged from once, and never into itself.
	const merged = new Set<Field>();
	while (todo.length) {
		const [x, y] = todo.pop()!;
		if (x === y || merged.has(y)) continue;
		merged.add(y);
		x.count += y.count;
		mergeStats(x.values, y.values);
		if (y.object) {
			if (x.object) mergeObjects(x.object, y.object, todo);
			else x.object = y.object;
		}
		if (y.list) {
			if (x.list) mergeLists(x.list, y.list, todo);
			else x.list = y.list;
		}
		if (y.map) {
			if (x.map) mergeMaps(x.map, y.map, todo);
			else x.map = y.map;
		}
	}
}

/** Each merges what it can and leaves the fields both have on `todo`. */
function mergeObjects(a: ObjectShape, b: ObjectShape, todo: Pairs) {
	if (a === b) return;
	a.count += b.count;
	for (const [k, f] of b.fields) {
		const mine = a.fields.get(k);
		if (mine) todo.push([mine, f]);
		else a.fields.set(k, f);
	}
}
function mergeLists(a: ListShape, b: ListShape, todo: Pairs) {
	if (a === b) return;
	a.count += b.count;
	a.items += b.items;
	a.read += b.read;
	a.minLength = Math.min(a.minLength, b.minLength);
	a.maxLength = Math.max(a.maxLength, b.maxLength);
	todo.push([a.item, b.item]);
}
function mergeMaps(a: MapShape, b: MapShape, todo: Pairs) {
	if (a === b) return;
	a.count += b.count;
	a.keys += b.keys;
	a.read += b.read;
	for (const k of b.sampleKeys)
		if (a.sampleKeys.length < 5 && !a.sampleKeys.includes(k))
			a.sampleKeys.push(k);
	todo.push([a.value, b.value]);
}
