// Leaves fields out of a copy of the data (added-fields.ts adds them): the ones named, and the ones the
// options hide. What goes is decided by the data and the names given, never by how the page draws a
// list or how many items it has: a file with one order loses what a file with two does.
import { everyItem } from './added-fields';
import {
	pathPattern,
	matches,
	bareName,
	parsePattern,
	type AuiOptions,
	type Path
} from './aui';
import { closestName } from './closest-name';
import { isPlainObject } from './guards';
import { headerColumns } from './header-columns';
import { setOwn } from './record';
import type { OptionsAt } from './shown-table';
import { keepWritten } from './values/written-digits';

/** Says which fields to leave out of a copy. */
export interface DropOptions {
	/** Leaves out every field whose options set `hidden`, wherever it is. */
	hidden?: boolean;
	/** Names the fields to leave out: each text one name, or several with commas between them. */
	drop?: readonly string[];
	/** Names the only fields to keep, as `drop` does. */
	pick?: readonly string[];
	/** Names the lists `drop` and `pick` apply to (`$`, `$.orders[].lines`). Unset, the outermost ones. */
	tables?: readonly string[];
}

/** Holds the fields left out at one place. */
export interface DroppedFields {
	/** Gives the place: a list of objects, whose items lost the fields, or an object. */
	path: Path;
	fields: string[];
}

export interface WithoutFields {
	value: unknown;
	/** Lists the places that lost fields, outer before inner, the items of a list as one. */
	dropped: DroppedFields[];
	/** Says what the names had nothing to be checked against: the lists are empty. */
	unchecked?: true;
}

/** Holds a list `drop` and `pick` may apply to, or an object of records (`{ "u1": {…}, "u2": {…} }`). */
interface List {
	path: Path;
	/** Holds the items that are objects. */
	items: Record<string, unknown>[];
	/** Holds the fields a CSV's header names, which no row may fill. */
	header: readonly string[];
}

const placeOf = (path: Path) =>
	pathPattern(everyItem(path)).replaceAll('[*]', '[]');

const isRecords = (v: unknown): v is Record<string, Record<string, unknown>> =>
	isPlainObject(v)
	&& Object.keys(v).length > 0
	&& Object.values(v).every(isPlainObject);

const listOfObjects = (v: unknown, path: Path): List | undefined => {
	if (!Array.isArray(v)) return undefined;
	const items = v.filter(isPlainObject);
	const header = headerColumns(v) ?? [];
	return items.length || header.length ? { path, items, header } : undefined;
};

const holds = (list: List, name: string) =>
	list.header.includes(name)
	|| list.items.some((item) => Object.hasOwn(item, name));

/** Holds what a walk over the document finds: its lists, and whether any is empty. */
interface Found {
	lists: List[];
	empty: boolean;
}

/** Finds the outermost lists of objects; a list of lists is looked into. */
function outermost(
	v: unknown,
	named: readonly string[],
	path: Path = [],
	out: Found = { lists: [], empty: false }
): Found {
	const list = listOfObjects(v, path);
	if (list) out.lists.push(list);
	else if (Array.isArray(v)) {
		if (!v.length) out.empty = true;
		v.forEach((x, i) => outermost(x, named, [...path, i], out));
	} else if (isPlainObject(v)) {
		// Records keyed by id, where a name given is a field of theirs: else the object only holds the rest.
		const records = isRecords(v)
			? { path, items: Object.values(v), header: [] }
			: undefined;
		if (records && named.some((n) => holds(records, n)))
			out.lists.push(records);
		else
			for (const [k, x] of Object.entries(v))
				outermost(x, named, [...path, k], out);
	}
	return out;
}

/**
 * Lists the places of the data's lists of objects and of its records keyed by name, at any depth, the items of a
 * list as one (`$.orders[].lines`), for an error to name: `--table` takes each. A record of one is left unnamed,
 * as any object that holds an object is one.
 */
function listPlaces(value: unknown): string[] {
	const out = new Set<string>();
	eachBranch(value, (v, path) => {
		if (listOfObjects(v, path) || (isRecords(v) && Object.keys(v).length > 1))
			out.add(placeOf(path));
	});
	return [...out];
}

/** Visits every list and object of the data, outer before inner, each with its path. */
export function eachBranch(
	value: unknown,
	visit: (v: unknown[] | Record<string, unknown>, path: Path) => void,
	path: Path = []
): void {
	if (!Array.isArray(value) && !isPlainObject(value)) return;
	visit(value, path);
	for (const [k, x] of Array.isArray(value)
		? value.entries()
		: Object.entries(value))
		eachBranch(x, visit, [...path, k]);
}

/** Finds the lists at the places `tables` names. */
function listsAt(value: unknown, tables: readonly string[]) {
	const wanted = tables.map((raw) => {
		const segments = parsePattern(raw);
		if (!segments)
			throw new Error(
				`--table: ${raw}? A path such as $, $.orders or $.orders[].lines.`
			);
		return { raw, segments, met: false };
	});
	const found: Found = { lists: [], empty: false };
	eachBranch(value, (v, path) => {
		const asked = wanted.filter((w) => matches(w.segments, path));
		if (!asked.length) return;
		const named =
			listOfObjects(v, path)
			?? (isRecords(v)
				? { path, items: Object.values(v), header: [] }
				: undefined);
		if (named) found.lists.push(named);
		else if (Array.isArray(v) && !v.length) found.empty = true;
		else return;
		for (const w of asked) w.met = true;
	});
	const missed = wanted.find((w) => !w.met);
	if (missed) {
		const places = listPlaces(value);
		const close = closestName(missed.raw, places);
		const all = places.slice(0, 10).join(', ');
		throw new Error(
			`--table: no list of objects at ${missed.raw}${close ? ` (did you mean ${close}?)` : ''}. ${all ? `Lists in the data: ${all}.` : 'The data has none.'}`
		);
	}
	return found;
}

/** Reads the names a flag gives: each text whole where a field has that name, else split at its commas. */
function namesIn(
	flag: string,
	texts: readonly string[],
	lists: readonly List[],
	/** Gives the fields one name stands for: two CSV columns under one heading. */
	alike: (name: string) => readonly string[]
): Set<string> {
	const out = new Set<string>();
	const known = (name: string) =>
		alike(name).filter((n) => lists.some((l) => holds(l, n)));
	for (const text of texts) {
		const whole = known(text.trim());
		if (whole.length) {
			for (const n of whole) out.add(n);
			continue;
		}
		for (const name of text.split(',').map((s) => s.trim())) {
			if (!name) continue;
			const names = known(name);
			if (!names.length) throw new Error(noField(flag, name, lists));
			for (const n of names) out.add(n);
		}
	}
	if (!out.size) throw new Error(`${flag}: no column named.`);
	return out;
}

/** Says a name is no field of the lists, with the closest one there is. */
function noField(flag: string, name: string, lists: readonly List[]): string {
	const fields = new Set(
		lists.flatMap((l) => [...l.header, ...l.items.flatMap(Object.keys)])
	);
	const at = [...new Set(lists.map((l) => placeOf(l.path)))].join(', ');
	const close = closestName(name, fields);
	// Windows PowerShell hands id,email over as the one text "id email".
	const spaced = name.split(/\s+/);
	const joined =
		spaced.length > 1 && spaced.every((s) => fields.has(s))
			? ` PowerShell takes a comma for a list: write ${flag} '${spaced.join(',')}'.`
			: '';
	// Without a close one, the columns there are: a file read another way than its writer meant.
	const some = [...fields].slice(0, 10);
	const all = ` Its columns: ${some.join(', ')}${fields.size > some.length ? ', …' : ''}.`;
	return `${flag}: no column "${name}" at ${at}${close ? ` (did you mean "${close}"?)` : ''}.${joined || (close ? '' : all)}`;
}

/** Collects, by place, the fields left out there. */
class Dropped {
	readonly #by = new Map<string, DroppedFields>();
	add(path: Path, field: string) {
		const key = placeOf(path);
		let at = this.#by.get(key);
		if (!at)
			this.#by.set(
				key,
				(at = {
					path: everyItem(path),
					fields: []
				})
			);
		if (!at.fields.includes(field)) at.fields.push(field);
	}
	get list() {
		return [...this.#by.values()].sort((a, b) => a.path.length - b.path.length);
	}
}

/** Names the fields the options may hide, or `true` where a pattern may hide any: only those are asked about. */
function hiddenNames(layers: readonly (AuiOptions | undefined)[]) {
	const out = new Set<string>();
	for (const layer of layers)
		for (const [pattern, options] of Object.entries(layer ?? {})) {
			if (!options.hidden) continue;
			const last = parsePattern(pattern)?.at(-1) ?? bareName(pattern)!.name;
			if (last === '*' || /[*?]/.test(last)) return true;
			out.add(last);
		}
	return out;
}

/**
 * Returns `value` without the fields `o` leaves out. A name or a table that matches nothing throws, with
 * the closest one there is, and so does `pick` over several outermost lists without `tables`: a
 * copy never keeps a field it was told to leave out without a word.
 */
export function withoutFields(
	value: unknown,
	o: DropOptions,
	optionsAt: OptionsAt,
	layers: readonly (AuiOptions | undefined)[],
	alike: (name: string) => readonly string[] = (name) => [name]
): WithoutFields {
	const byName = !!(o.drop?.length || o.pick?.length);
	const gone = new Map<object, (field: string) => boolean>();
	const listOf = new Map<object, Path>();
	let goneAtRoot: ((field: string) => boolean) | undefined;
	let unchecked = false;
	if (byName) {
		const texts = [...(o.drop ?? []), ...(o.pick ?? [])];
		const names = texts.flatMap((s) => [
			...alike(s.trim()),
			...s.split(',').flatMap((n) => alike(n.trim()))
		]);
		const { lists, empty } = o.tables?.length
			? listsAt(value, o.tables)
			: outermost(value, names);
		const places = [...new Set(lists.map((l) => placeOf(l.path)))];
		if (o.pick?.length && !o.tables?.length && places.length > 1)
			throw new Error(
				`--pick: the data has several lists (${places.join(', ')}). Name the one to pick from with --table.`
			);
		if (lists.length) {
			const drop = o.drop?.length
				? namesIn('--drop', o.drop, lists, alike)
				: undefined;
			const pick = o.pick?.length
				? namesIn('--pick', o.pick, lists, alike)
				: undefined;
			const isGone = (f: string) =>
				!!drop?.has(f) || (pick !== undefined && !pick.has(f));
			for (const l of lists) {
				if (!l.path.length) goneAtRoot = isGone;
				for (const item of l.items) {
					gone.set(item, isGone);
					listOf.set(item, l.path);
				}
			}
		} else if (empty) unchecked = true;
		else
			throw new Error(
				`${o.drop?.length ? '--drop' : '--pick'}: the data holds no list of objects to leave columns out of.`
			);
	}
	const hidden = o.hidden ? hiddenNames(layers) : new Set<string>();
	const dropped = new Dropped();
	const isHidden = (path: Path, key: string) =>
		(hidden === true || hidden.has(key))
		&& optionsAt([...path, key])?.hidden === true;

	const walk = (v: unknown, path: Path): unknown => {
		if (Array.isArray(v)) {
			let changed = false;
			const out = v.map((x, i) => {
				const y = walk(x, [...path, i]);
				if (y !== x) changed = true;
				return y;
			});
			if (!changed) return v;
			keepWritten(v, out);
			return out;
		}
		if (!isPlainObject(v)) return v;
		const named = gone.get(v);
		// An item is told by its list, a nested object by its own place.
		const place =
			listOf.get(v)
			?? (typeof path.at(-1) === 'number' ? path.slice(0, -1) : path);
		const out: Record<string, unknown> = {};
		let changed = false;
		for (const [k, x] of Object.entries(v)) {
			if (named?.(k) || isHidden(path, k)) {
				dropped.add(place, k);
				changed = true;
				continue;
			}
			const y = walk(x, [...path, k]);
			if (y !== x) changed = true;
			setOwn(out, k, y);
		}
		if (!changed) return v;
		keepWritten(v, out);
		return out;
	};
	const out = walk(value, []);
	// A CSV's column no row fills is dropped too, though no item held it.
	for (const name of headerColumns(value) ?? [])
		if (goneAtRoot?.(name) || isHidden([0], name)) dropped.add([], name);
	return {
		value: out,
		dropped: dropped.list,
		...(unchecked && { unchecked: true as const })
	};
}
