import {
	anyWritten,
	copyKeepingWritten,
	keepWritten,
	rememberWritten,
	writtenAt,
	writtenPair
} from './values/written-digits';
import {
	cutShortBase64Json,
	parseBase64Json,
	parseJwt
} from './formats/encoded';
import { repairCutJson } from './formats/cut-json';
import { recordOf, setOwn } from './record';
import {
	internalKey,
	isFiniteNumber,
	isNumeric,
	isPlainObject,
	valueAt,
	type Brand
} from './guards';
import { displayName, formatCount } from '../i18n/intl';
import { refLabel, refOf } from './schema/refs';
import { isVersionSpec } from './values/semver';
import type { Path, View } from './aui';
import type { CompareRules } from './compare';
import { isBranch } from './find';
import { stringify } from './json';
import { keyWords } from './keys';
import { NOT_IN_FIRST, pairAnyOrder, sharedNames } from './match-items';
import { areObjectLists, listKey, listKeys, type ListKeys } from './list-keys';
import { titleRank } from './title-rank';
import { t, uiLanguage } from '../i18n/language.svelte';
import { formatMoneyObject, formatValue, isChipListKey } from './values';
import { parseJsonString } from './json';
import { moneyOf } from './values/money';

export type Primitive = string | number | boolean | null;

export type Shape =
	| { kind: 'primitive' }
	| { kind: 'empty'; of: 'array' | 'object' }
	| { kind: 'object' }
	| { kind: 'chips' }
	/** Shows a few numbers inline: `[ 6, 12 ]`. */
	| { kind: 'numbers' }
	/** Wraps a list of those like chips: sizes, coordinates, ranges. */
	| { kind: 'tuples' }
	/** Links to another place in the document, for `{ "$ref": … }` (see refs.ts). */
	| { kind: 'ref' }
	/** Shows `{ amount, currencyCode }` as one amount of money (see moneyOf). */
	| { kind: 'money' }
	| { kind: 'list' }
	/** Lays objects out as tiles in a grid, as a file manager's icons (`view: "tiles"` only). */
	| { kind: 'tiles' }
	/** Shows JSON text; `positional` when the data has no field names to show (see isPositional). */
	| { kind: 'json'; positional?: boolean }
	/** Writes it out as written in the file (locate.ts sourceOf). */
	| { kind: 'code' }
	/** Marks a pivot: rows are leaf paths, columns the object's top-level keys (see pivotShape). */
	| {
			kind: 'table';
			columns: ColumnKey[];
			rows: Row[];
			pivot?: PivotKind;
			/** Splits each row's key into its real segments, for grouping; pivot only. */
			segments?: Map<string, string[]>;
			/**
			 * Holds the same path with each list item by its place in the first column (NOT_IN_FIRST for one it
			 * lacks), as options name it (`$.*.lines[0].price`); pivot only.
			 */
			placed?: Map<string, Path>;
			/**
			 * Holds where each row's value sits under the pivoted object, per column that has it: the
			 * column, then the keys and list positions down to it; pivot only.
			 */
			places?: Map<string, Partial<Record<ColumnKey, Path>>>;
			/** Holds column headings the data itself suggests, e.g. a key column's shared path. */
			labels?: Record<string, string>;
	  };

/**
 * Says what a pivot is for. `missing`: columns are meant to hold different values for the same keys
 * (translations), so gaps matter. `differs`: columns are meant to agree (environment configs),
 * so disagreements matter.
 */
export type PivotKind = 'missing' | 'differs';

/** Holds the array index or object key a row came from. */
export type RowKey = string | number;

export interface Row {
	key: RowKey;
	cells: Record<string, unknown>;
}

/**
 * Holds a column's key: a field name, a field from inside a column (`customer.name`, `lines[].sku`) or one
 * of ours (internalKey). Not its heading, which is a Label.
 */
export type ColumnKey = Brand<string, 'ColumnKey'>;
/** Marks a string as naming a column: field names from the data or the options, derived keys. */
export const columnKey = (key: string) => key as ColumnKey;
/** Stands, in a `columns` option, for the columns it doesn't name, in their own order. */
export const REST = columnKey('...');

export const KEY_COLUMN = columnKey(internalKey('key'));
export const VALUE_COLUMN = columnKey(internalKey('value'));
/** Holds a pivot row's note: what explains its key (a YAML comment, a schema's description). */
export const NOTE_COLUMN = columnKey(internalKey('note'));

/** Tells whether a pivot column is being compared: every one but the key and the note. */
export const isComparedColumn = (c: ColumnKey) =>
	c !== KEY_COLUMN && c !== NOTE_COLUMN;

/**
 * Wide exports (BI tools, database dumps) run to a few hundred columns and still read as
 * tables; past this, objects are maps (thousands of distinct keys), and a grid of them would
 * cost more cells than anyone scrolls through.
 */
const MAX_COLUMNS = 300;
/** Sets the row count at or below which a table shows without search or paging. */
export const SMALL_TABLE = 5;
const CHIP_MAX_LEN = 24;
const CHIP_MAX_ITEMS = 20;
const PRIMITIVE_TABLE_MIN = 20;

export function isPrimitive(v: unknown): v is Primitive {
	return v === null || typeof v !== 'object';
}

/** Unwraps a string that contains JSON; leaves everything else untouched. */
export function unwrap(v: unknown): unknown {
	return typeof v === 'string' ? (parseJsonString(v) ?? v) : v;
}

export function unionKeys(objects: Record<string, unknown>[]): ColumnKey[] {
	const seen = new Set<string>();
	for (const o of objects) for (const k in o) seen.add(k);
	return [...seen].map(columnKey);
}

/** Tells whether rows have objects sharing keys well enough to read as columns. */
function looksTabular(
	objects: Record<string, unknown>[],
	columns: string[]
): boolean {
	if (columns.length === 0 || columns.length > MAX_COLUMNS) return false;
	// One row reads better as a field list; a few rows of one field don't need a grid either.
	if (objects.length === 1) return false;
	if (columns.length === 1 && objects.length <= SMALL_TABLE) return false;
	return fill(objects, columns) >= 0.4 || sharedCore(objects, columns);
}

/** Computes the share of the cells that hold a field: 1 when every object has every column. */
function fill(objects: Record<string, unknown>[], columns: string[]): number {
	const avg =
		objects.reduce((n, o) => n + Object.keys(o).length, 0) / objects.length;
	return avg / columns.length;
}

/** Below this many, a few odd objects decide what the rest share. */
const CORE_MIN_ROWS = 10;

/**
 * Detects many objects sharing a core of fields, each having nearly all of it, plus rare extras
 * that only some have: package lock entries all have a version, a few have `cpu` or `bin`.
 * The extras leave most cells empty but don't make the objects any less alike.
 */
function sharedCore(
	objects: Record<string, unknown>[],
	columns: string[]
): boolean {
	if (objects.length < CORE_MIN_ROWS) return false;
	const core = columns.filter(
		(c) => objects.filter((o) => c in o).length * 2 >= objects.length
	);
	return core.length > 0 && fill(objects, core) >= 0.9;
}

/** Fewer entries read fine as fields: `engines: { node: ">=18" }`. */
const VERSION_TABLE_MIN = 3;

/**
 * Reads `{ "svelte": "^5.0.0", "vite": "8.3.4" }`, names pinned to versions as a package's
 * dependencies are, as a table of name and version, one per row, sortable by version.
 */
function versionTable(entries: [string, unknown][]): Shape | undefined {
	if (entries.length < VERSION_TABLE_MIN) return undefined;
	if (!entries.every(([, v]) => typeof v === 'string' && isVersionSpec(v)))
		return undefined;
	const name = columnKey('name');
	const version = columnKey('version');
	return {
		kind: 'table',
		columns: [name, version],
		rows: entries.map(([k, v]) => ({
			key: k,
			cells: { [name]: k, [version]: v }
		}))
	};
}

/** Builds a keyed table's row: the key, then the object's fields, their numbers' written digits kept. */
function keyedCells(
	key: RowKey,
	fields: Record<string, unknown>
): Record<string, unknown> {
	const cells = { [KEY_COLUMN]: key, ...fields };
	keepWritten(fields, cells);
	return cells;
}

/**
 * Turns objects keyed by name into rows, the key in a column of its own. A path every key starts
 * with (`node_modules/` in a package lock) moves to the column's heading.
 */
function keyedTable(
	entries: [RowKey, Record<string, unknown>][],
	columns: ColumnKey[]
): Shape {
	const prefix = sharedPath(entries.map(([k]) => String(k)));
	const shown = (k: RowKey) =>
		prefix && String(k).startsWith(prefix) ? String(k).slice(prefix.length) : k;
	return {
		kind: 'table',
		columns: [KEY_COLUMN, ...columns],
		rows: entries.map(([k, v]) => ({
			key: k,
			cells: keyedCells(shown(k), v)
		})),
		...(prefix && {
			labels: { [KEY_COLUMN]: t('value.keyColumn', { prefix }) }
		})
	};
}

/** Finds the leading path all non-empty keys share, through its last `/`; '' when there is none. */
function sharedPath(keys: string[]): string {
	const named = keys.filter(Boolean);
	if (named.length < 2) return '';
	let common = named[0];
	for (const k of named) {
		let i = 0;
		while (i < common.length && common[i] === k[i]) i++;
		common = common.slice(0, i);
	}
	return common.slice(0, common.lastIndexOf('/') + 1);
}

/**
 * Detects protobuf-style arrays (Google's apps send these): fields by position, no names to show.
 * Told apart from grids and header-row tables by an array that mixes nested arrays with
 * values or nulls, and by having no objects at all. Looks at the first nodes only.
 */
export function isPositional(value: unknown[]): boolean {
	let budget = 5000;
	let mixed = false;
	// A stack, not recursion: nesting can be thousands deep.
	const stack: unknown[][] = [value];
	while (stack.length && budget > 0) {
		const a = stack.pop()!;
		let arrays = 0;
		for (const v of a) {
			if (--budget < 0) break;
			if (isPlainObject(v)) return false;
			if (Array.isArray(v)) {
				arrays++;
				stack.push(v);
			}
		}
		if (arrays > 0 && arrays < a.length) mixed = true;
	}
	return mixed;
}

/**
 * Remembers each list's shape, by its key and the language its labels are in. A document is never
 * changed in place, and several views ask the same of one list: on 3M rows, five asked as a table
 * opened, each walking every row.
 */
const shapes = new WeakMap<unknown[], Map<string, Shape>>();

export function detectShape(value: unknown, key?: string): Shape {
	if (!Array.isArray(value)) return ownCells(shapeOf(value, key));
	const of = `${uiLanguage()}\n${key ?? ''}`;
	let known = shapes.get(value);
	if (!known) shapes.set(value, (known = new Map()));
	let shape = known.get(of);
	if (!shape) known.set(of, (shape = ownCells(shapeOf(value, key))));
	return shape;
}

/**
 * Gives a table's rows their own empty field for each column named as something every object inherits
 * (`constructor`, `toString`, `__proto__`), where a row lacks it: read by name, a cell would otherwise
 * show what the row inherits. Copies those rows only; the document's own objects stay as they are, and a
 * table without such a column is returned as it is.
 */
function ownCells(shape: Shape): Shape {
	if (shape.kind !== 'table') return shape;
	const inherited = shape.columns.filter((c) => c in Object.prototype);
	if (!inherited.length) return shape;
	return {
		...shape,
		rows: shape.rows.map((r) => {
			const missing = inherited.filter((c) => !Object.hasOwn(r.cells, c));
			if (!missing.length) return r;
			const cells = copyKeepingWritten(r.cells);
			for (const c of missing) setOwn(cells, c, undefined);
			return { ...r, cells };
		})
	};
}

function shapeOf(value: unknown, key?: string): Shape {
	if (isPrimitive(value)) return { kind: 'primitive' };
	if (refOf(value) !== undefined) return { kind: 'ref' };
	if (moneyOf(value)) return { kind: 'money' };

	if (Array.isArray(value)) {
		if (value.length === 0) return { kind: 'empty', of: 'array' };
		if (isPositional(value)) return { kind: 'json', positional: true };
		const grid = gridShape(value);
		if (grid) return grid;
		if (value.every(isShortNumberList)) return { kind: 'tuples' };

		const nonNull = value.filter((v) => v !== null);
		if (nonNull.length > 0 && nonNull.every(isPlainObject)) {
			const columns = unionKeys(nonNull);
			if (looksTabular(nonNull, columns)) {
				return {
					kind: 'table',
					columns,
					rows: value.map((v, i) => ({
						key: i,
						cells: isPlainObject(v) ? v : {}
					}))
				};
			}
		}

		const matrix = matrixShape(value);
		if (matrix) return matrix;

		if (value.every(isPrimitive)) {
			const short = value.every(
				(v) =>
					typeof v === 'string' && v.length <= CHIP_MAX_LEN && !v.includes('\n')
			);
			if (short && (isChipListKey(key) || value.length <= CHIP_MAX_ITEMS))
				return { kind: 'chips' };
			// Inline at any length: a table of numbers by position adds nothing but rows.
			if (value.every(isNumeric)) return { kind: 'numbers' };
			if (value.length >= PRIMITIVE_TABLE_MIN) {
				return {
					kind: 'table',
					columns: [VALUE_COLUMN],
					rows: value.map((v, i) => ({ key: i, cells: { [VALUE_COLUMN]: v } }))
				};
			}
		}
		return { kind: 'list' };
	}

	const obj = value as Record<string, unknown>;
	const entries = Object.entries(obj);
	if (entries.length === 0) return { kind: 'empty', of: 'object' };

	// Locale bundles ({ en: {...}, fr: {...} }) compare best key by key, one column per language.
	const versions = versionTable(entries);
	if (versions) return versions;
	if (looksLikeTranslations(entries)) return pivotShape(obj, 'missing');
	if (looksLikeEnvironments(entries)) return pivotShape(obj, 'differs');

	// A dictionary keyed by id, e.g. { "u1": {...}, "u2": {...} }.
	if (entries.length >= 3 && entries.every(([, v]) => isPlainObject(v))) {
		const keyed = entries as [string, Record<string, unknown>][];
		const objects = keyed.map(([, v]) => v);
		const columns = unionKeys(objects);
		if (
			columns.length > 0
			&& columns.length <= MAX_COLUMNS
			&& (fill(objects, columns) >= 0.6 || sharedCore(objects, columns))
		)
			return keyedTable(keyed, columns);
	}

	return { kind: 'object' };
}

export type ViewShape = Shape;

/** Gives the shape for an explicit `view` option; falls back to detection when the value can't take that view. */
export function shapeFor(
	value: unknown,
	key: string | undefined,
	view: View | undefined
): ViewShape {
	if (!view || view === 'auto' || isPrimitive(value))
		return detectShape(value, key);
	if (view === 'json') return { kind: 'json' };
	if (view === 'code') return { kind: 'code' };
	const auto = detectShape(value, key);
	if (auto.kind === 'empty') return auto;
	switch (view) {
		case 'object':
			return { kind: 'object' };
		case 'list':
			return Array.isArray(value) ? { kind: 'list' } : auto;
		case 'chips':
			return Array.isArray(value) && value.every(isPrimitive)
				? { kind: 'chips' }
				: auto;
		case 'tiles':
			return Array.isArray(value) && value.every(isPlainObject)
				? { kind: 'tiles' }
				: auto;
		case 'table':
		case 'graph':
			// A graph of a table's rows opens above the table itself.
			return auto.kind === 'table' ? auto : forceTable(value);
		case 'pivot':
			// An auto-detected translation pivot keeps its kind; anything else compares values.
			if (auto.kind === 'table' && auto.pivot) return auto;
			return isPlainObject(value) && Object.values(value).every(isPlainObject)
				? pivotShape(value, 'differs')
				: auto;
		// Drawn by their own views (rowLists, a plugin's); anything they can't take shows as detected.
		default:
			return auto;
	}
}

/**
 * Tells whether a key names a language (`en`, `pt-BR`, `zh_Hant`, `es-419`); `api` and `web` don't. One
 * with a region there is none of (`en_EN`, as projects that want a region everywhere write it) counts
 * by its language.
 */
export const isLocale = (k: string) =>
	displayName('en', 'language', k) !== undefined
	|| (/^[a-z]{2,3}[-_][A-Z]{2}$/.test(k)
		&& displayName('en', 'language', k.split(/[-_]/)[0]) !== undefined);

/** Lists keys that name a deployment environment. */
const ENVIRONMENTS = new Set(
	'local dev develop development test testing qa uat stage staging preprod preview demo sandbox prod production live'.split(
		' '
	)
);

/** Recognizes per-environment config (`{ dev: {...}, staging: {...}, prod: {...} }`), compared setting by setting. */
function looksLikeEnvironments(entries: [string, unknown][]): boolean {
	return (
		entries.length >= 2
		&& entries.every(
			([k, v]) => ENVIRONMENTS.has(k.toLowerCase()) && isPlainObject(v)
		)
	);
}

/** Stands for the language an app is written in beside those its translations name: Android's folder `values`. */
export const UNNAMED_SOURCE = 'values';

/** Holds the share of values that are text from which locale keys hold translations. */
const MOSTLY_TEXT = 0.8;

/**
 * Detects locale keys holding mostly text. Locale keys alone aren't enough: per-locale records of
 * numbers and flags ({ "cs-CZ": { speakers: 10700000, rtl: false } }) read better as a table.
 */
function looksLikeTranslations(entries: [string, unknown][]): boolean {
	if (
		entries.length < 2
		|| !entries.every(
			([k, v]) => isPlainObject(v) && (isLocale(k) || k === UNNAMED_SOURCE)
		)
	)
		return false;
	let leaves = 0;
	let text = 0;
	for (const [, v] of entries)
		for (const leaf of flattenLeaves(v as Record<string, unknown>).values()) {
			leaves++;
			if (typeof leaf === 'string') text++;
		}
	return leaves > 0 && text / leaves >= MOSTLY_TEXT;
}

/**
 * Tells whether sides compared are one thing in several languages: they are named by them, and hold
 * mostly text, also in lists of objects (looksLikeTranslations counts a list as one value, as a table of
 * them does). Their texts differ because they are translated, so none tells which item of a list is which.
 */
export function comparesLanguages(sides: Record<string, unknown>): boolean {
	const entries = Object.entries(sides);
	if (
		entries.length < 2
		|| !entries.every(([k]) => isLocale(k) || k === UNNAMED_SOURCE)
	)
		return false;
	if (looksLikeTranslations(entries)) return true;
	let leaves = 0;
	let text = 0;
	const todo = entries.map(([, v]) => v);
	while (todo.length) {
		const v = todo.pop();
		if (isPlainObject(v)) for (const x of Object.values(v)) todo.push(x);
		else if (Array.isArray(v) && v.length && v.every(isPlainObject))
			for (const x of v) todo.push(x);
		else {
			leaves++;
			if (typeof v === 'string') text++;
		}
	}
	return leaves > 0 && text / leaves >= MOSTLY_TEXT;
}

/** Tells whether an object's values read as the sides of a comparison by their names: languages, environments. */
export function comparedByName(value: Record<string, unknown>): boolean {
	// The values first: cheap for the many objects that are no comparison.
	if (!Object.values(value).every(isPlainObject)) return false;
	const entries = Object.entries(value);
	return looksLikeEnvironments(entries) || looksLikeTranslations(entries);
}

/** Lists every primitive (or array) inside an object, by dotted path: `{a:{b:1}}` → `a.b` = 1. */
export function flattenLeaves(
	o: Record<string, unknown>,
	prefix = ''
): Map<string, unknown> {
	const out = new Map<string, unknown>();
	for (const [k, v] of Object.entries(o)) {
		const p = prefix ? `${prefix}.${k}` : k;
		if (isPlainObject(v) && Object.keys(v).length) {
			for (const [q, leaf] of flattenLeaves(v, p)) out.set(q, leaf);
		} else out.set(p, v);
	}
	return out;
}

const ABSENT = Symbol('absent');

/** Holds a child of an object or list a pivot opens: its value, and the key or position it sits at. */
type Child = readonly [unknown, string | number];

/** Holds what a pivot's walk finds at one key path: each column's value there, and where it sits. */
interface Walked {
	segments: string[];
	/** Holds the same path with each list item by its place in the first column that has it. */
	at: Path;
	values: unknown[];
	places: (Path | undefined)[];
}

/** Finds what each column's value opens into, by the names its items share with the others'; undefined for a leaf. */
function childrenOf(
	values: unknown[],
	{ segments, at }: { segments: string[]; at: Path },
	o: { rules?: CompareRules; keys: ListKeys }
): (Map<string, Child> | undefined)[] {
	const lists = values.filter(Array.isArray);
	const named = areObjectLists(lists)
		? namedItems(lists, { path: at, named: segments, ...o })
		: [];
	return values.map((v) => {
		if (isPlainObject(v) && Object.keys(v).length)
			return new Map(Object.entries(v).map(([k, x]) => [k, [x, k]]));
		return Array.isArray(v) && v.length ? named[lists.indexOf(v)] : undefined;
	});
}

/** Names the items of each list, matched ones alike, each with its place in its own list. */
function namedItems(
	lists: unknown[][],
	o: { path: Path; named: string[]; rules?: CompareRules; keys: ListKeys }
): Map<string, Child>[] {
	const { path, named, rules, keys } = o;
	const rule = rules?.(path, named);
	if (rule?.match === 'position')
		return lists.map(
			(l) => new Map(l.map((item, i) => [String(i), [item, i]]))
		);
	const id = listKey(lists, rule, () => keys.guess(path));
	if (id === undefined && rule?.unordered) {
		/** Holds each item no other so far is the same as: its place names it, among the first list's and those only later ones have. */
		const known: { list: unknown[]; at: number }[] = [];
		return lists.map((list, side) => {
			const from = pairAnyOrder(
				known.map((k) => k.list[k.at]),
				list,
				(i, j) => {
					const k = known[i];
					const place = k.list === lists[0] ? k.at : NOT_IN_FIRST;
					return rules!.same(k.list[k.at], list[j], {
						path: [...path, place],
						named: [...named, String(i)],
						loose: true,
						keys,
						written: writtenPair(k.list, k.at, list, j)
					});
				}
			);
			return new Map(
				list.map((item, j): [string, Child] => {
					const name = side && from[j] >= 0 ? from[j] : known.length;
					if (name === known.length) known.push({ list, at: j });
					return [String(name), [item, j]];
				})
			);
		});
	}
	const { names } = sharedNames(lists, id, keys.languages);
	return lists.map(
		(l, side) => new Map(l.map((item, i) => [names[side][i], [item, i]]))
	);
}

/** Gives the step to a child: its key, or a list item's place in the first column, which may lack it. */
function stepAt(here: readonly (Child | undefined)[]): string | number {
	const [first] = here;
	const step = (first ?? here.find((child) => child))![1];
	return typeof step === 'number' && !first ? NOT_IN_FIRST : step;
}

/**
 * Walks all columns' values at one path together. Objects open into their keys; lists of
 * objects open into their items, matched as a diff of two lists matches its rows (so
 * `clients › shop-web` matches whatever position it has); anything else is a leaf row. A column
 * holding a leaf where another holds an object gets the leaf row too. The comparison's rules can
 * name the field items match by (`by`), or let items no field tells apart line up with those that hold
 * the same (`unordered`).
 */
function walkTogether(
	top: Walked,
	o: { rules?: CompareRules; keys: ListKeys }
): Map<string, Walked> {
	const out = new Map<string, Walked>();
	/** Keeps a line under its path joined by dots, or as JSON where another line reads the same (`{"a.b": 1, "a": {"b": 2}}`). */
	const keep = (line: Walked) => {
		const joined = line.segments.join('.');
		out.set(out.has(joined) ? stringify(line.segments) : joined, line);
	};
	// An empty object or list beside a filled one adds nothing: its keys show as missing there.
	const empty = (v: unknown) =>
		(Array.isArray(v) && !v.length)
		|| (isPlainObject(v) && !Object.keys(v).length);
	// A stack, not recursion: depth costs nothing.
	const todo = [top];
	while (todo.length) {
		const line = todo.pop()!;
		const { values, places, segments, at } = line;
		// Most lines are leaves: values that open into nothing.
		if (segments.length && !values.some(isBranch)) {
			keep(line);
			continue;
		}
		const children = childrenOf(values, { segments, at }, o);
		const branches = children.some(Boolean);
		if (
			segments.length
			&& values.some(
				(v, i) => v !== ABSENT && !children[i] && !(branches && empty(v))
			)
		)
			keep({
				segments,
				at,
				values: values.map((v, i) => (children[i] ? ABSENT : v)),
				places: values.map((v, i) =>
					children[i] || v === ABSENT ? undefined : places[i]
				)
			});
		const keys = new Set(children.flatMap((c) => (c ? [...c.keys()] : [])));
		const inside: Walked[] = [];
		for (const k of keys) {
			const here = children.map((c) => c?.get(k));
			inside.push({
				values: here.map((child) => (child ? child[0] : ABSENT)),
				places: here.map((child, i) => child && [...places[i]!, child[1]]),
				segments: [...segments, k],
				at: [...at, stepAt(here)]
			});
		}
		// Last first onto the stack, so they come off in order.
		while (inside.length) todo.push(inside.pop()!);
	}
	return out;
}

/**
 * Turns `{ en: {...}, fr: {...} }` into one row per leaf path with a column per top-level key,
 * so the same key's values sit side by side. A path one column lacks is simply absent from that
 * row's cells (rendered as missing). Path order follows first appearance across columns.
 * `rules`, a comparison's (compare.ts), say how lists line up.
 */
export function pivotShape(
	o: Record<string, unknown>,
	kind: PivotKind = 'differs',
	rules?: CompareRules
): Shape {
	const columns = Object.keys(o).map(columnKey);
	const values = columns.map((c) => o[c]);
	const languages = kind === 'missing' || comparesLanguages(o);
	const entries = walkTogether(
		{ values, places: columns.map((c) => [c]), segments: [], at: [] },
		{ rules, keys: listKeys(() => [values], rules, languages) }
	);
	const segments = new Map([...entries].map(([p, e]) => [p, e.segments]));
	const places = new Map(
		[...entries].map(([p, e]) => [
			p,
			Object.fromEntries(
				columns.flatMap((c, i) => (e.places[i] ? [[c, e.places[i]]] : []))
			) as Partial<Record<ColumnKey, Path>>
		])
	);
	return {
		kind: 'table',
		pivot: kind,
		segments,
		placed: new Map([...entries].map(([p, e]) => [p, e.at])),
		places,
		columns: [KEY_COLUMN, ...columns],
		rows: [...entries].map(([p, e]) => {
			const cells: Record<string, unknown> = { [KEY_COLUMN]: p };
			columns.forEach((c, i) => {
				if (e.values[i] === ABSENT) return;
				cells[c] = e.values[i];
				// Keeps the digits a number was written with, found on the object holding it in its side.
				const place = anyWritten() ? e.places[i] : undefined;
				const written =
					place && writtenAt(valueAt(o, place.slice(0, -1)), place.at(-1)!);
				if (written) rememberWritten(cells, c, written);
			});
			return { key: p, cells };
		})
	};
}

/**
 * Joins what the compared columns say of one key into one note: said once when they agree, each
 * column's own, named, when they don't ("en: Tooltip on Save" over "cs: Informal on purpose").
 */
export function joinNotes(
	notes: [ColumnKey, string | undefined][]
): string | undefined {
	const said = notes.filter((n): n is [ColumnKey, string] => !!n[1]);
	if (new Set(said.map(([, n]) => n)).size <= 1) return said[0]?.[1];
	return said.map(([c, n]) => `${c}: ${n}`).join('\n');
}

/**
 * Adds each row's note to a pivot: what `describe` says of its key in each column compared
 * (`describe(column, segments)`), joined by joinNotes. A translation pivot shows the notes as a
 * column after the key, for a translator reading down the rows; any pivot keeps them for the
 * key's tooltip.
 */
export function withNotes(
	shape: Extract<Shape, { kind: 'table' }>,
	describe: (column: ColumnKey, segments: string[]) => string | undefined
): Extract<Shape, { kind: 'table' }> {
	if (!shape.pivot || !shape.segments) return shape;
	const compared = shape.columns.filter(isComparedColumn);
	let any = false;
	const rows = shape.rows.map((r) => {
		const segments = shape.segments!.get(String(r.key)) ?? [];
		const note = joinNotes(compared.map((c) => [c, describe(c, segments)]));
		if (!note) return r;
		any = true;
		const cells = copyKeepingWritten(r.cells);
		setOwn(cells, NOTE_COLUMN, note);
		return { ...r, cells };
	});
	if (!any) return shape;
	return {
		...shape,
		rows,
		columns:
			shape.pivot === 'missing'
				? [KEY_COLUMN, NOTE_COLUMN, ...compared]
				: shape.columns
	};
}

/** Turns any array or object into rows: objects spread into columns, everything else in a value column. */
function forceTable(value: unknown): Shape {
	const entries: [RowKey, unknown][] = Array.isArray(value)
		? value.map((v, i) => [i, v])
		: Object.entries(value as Record<string, unknown>);
	const keyed = !Array.isArray(value);
	const objects = entries.every(([, v]) => isPlainObject(v));
	if (objects) {
		const rows = entries as [RowKey, Record<string, unknown>][];
		const columns = unionKeys(rows.map(([, v]) => v));
		return keyed
			? keyedTable(rows, columns)
			: {
					kind: 'table',
					columns,
					rows: rows.map(([k, v]) => ({ key: k, cells: v }))
				};
	}
	return {
		kind: 'table',
		columns: keyed ? [KEY_COLUMN, VALUE_COLUMN] : [VALUE_COLUMN],
		rows: entries.map(([k, v]) => ({
			key: k,
			cells: keyed
				? { [KEY_COLUMN]: k, [VALUE_COLUMN]: v }
				: { [VALUE_COLUMN]: v }
		}))
	};
}

/** Recognizes `[["name","age"],["Ann",3],...]`: a header row of strings followed by rows of equal width. */
function matrixShape(value: unknown[]): Shape | undefined {
	if (value.length < 2 || !value.every((r) => Array.isArray(r)))
		return undefined;
	const rows = value as unknown[][];
	const [header, ...body] = rows;
	const width = header.length;
	if (width === 0 || width > MAX_COLUMNS) return undefined;
	if (!header.every((h) => typeof h === 'string')) return undefined;
	if (!body.every((r) => r.length === width && r.every(isPrimitive)))
		return undefined;
	if (new Set(header).size !== width) return undefined;
	const columns = header.map(columnKey);
	return {
		kind: 'table',
		columns,
		rows: body.map((r, i) => ({
			key: i + 1,
			cells: recordOf(columns, (j) => r[j])
		}))
	};
}

/** Narrower rows (pairs: an edge, a point) read fine inline as tuples. */
const GRID_MIN_WIDTH = 3;

/**
 * Recognizes a grid of values with no header row: rows of one length, at least three wide, holding
 * values only. A table with the positions for column names, rows numbered from 0: the
 * matrix reads as one, column by column, where tuples wrapped inline lose the columns.
 * A first row of distinct names is a header instead (see matrixShape).
 */
function gridShape(value: unknown[]): Shape | undefined {
	if (value.length < 2 || !value.every((r) => Array.isArray(r)))
		return undefined;
	const rows = value as unknown[][];
	const width = rows[0].length;
	if (width < GRID_MIN_WIDTH || width > MAX_COLUMNS) return undefined;
	if (!rows.every((r) => r.length === width && r.every(isPrimitive)))
		return undefined;
	if (rows[0].every((h) => typeof h === 'string') && matrixShape(value))
		return undefined;
	const columns = rows[0].map((_, j) => columnKey(String(j)));
	return {
		kind: 'table',
		columns,
		rows: rows.map((r, i) => ({
			key: i,
			cells: recordOf(columns, (j) => r[j])
		}))
	};
}

/** A list of at most a few numbers reads fine inline and needs no expanding. */
export const isShortNumberList = (v: unknown): v is (number | bigint)[] =>
	Array.isArray(v)
	&& v.length > 0
	&& v.length <= CHIP_MAX_ITEMS
	&& v.every(isNumeric);

/**
 * Tells whether numbers read as a series over something, worth a sparkline: long enough for a shape and
 * short enough to draw. Shorter lists are coordinates, colors, versions: read as written.
 */
export const isSeries = (v: unknown): v is number[] =>
	Array.isArray(v)
	&& v.length >= 5
	&& v.length <= 1000
	&& v.every(isFiniteNumber);

/** Finds the encoding of a token or base64 string holding JSON: worth opening, like an object. */
export function encodedKind(v: unknown): string | undefined {
	if (typeof v !== 'string') return undefined;
	if (parseJwt(v)) return t('value.encodedJwt');
	if (parseBase64Json(v) !== undefined) return t('value.encodedBase64Json');
	const cut = cutShortBase64Json(v);
	if (repairCutJson(cut ?? v))
		return cut === undefined
			? t('value.cutJsonBadge')
			: t('value.cutBase64JsonBadge');
}

/** Tells whether a string holds JSON cut short, plain or base64, as encodedKind reads it. */
export function isCutShort(v: unknown): boolean {
	if (typeof v !== 'string' || parseJwt(v) || parseBase64Json(v) !== undefined)
		return false;
	return !!repairCutJson(cutShortBase64Json(v) ?? v);
}

/** Describes a nested value briefly inline, used in table cells; a list's count in `locale`. */
export function summarize(
	v: unknown,
	titleField?: string,
	locale?: string,
	depth = 0
): string {
	const encoded = encodedKind(v);
	if (encoded) return encoded;
	const ref = refOf(v);
	if (ref !== undefined) return `→ ${refLabel(ref)}`;
	const money = moneyOf(v);
	if (money) return formatMoneyObject(money);
	const u = unwrap(v);
	if (Array.isArray(u))
		return t('count.items', {
			count: u.length,
			n: formatCount(u.length, locale)
		});
	if (isPlainObject(u)) {
		const keys = Object.keys(u);
		const single = u[keys[0]];
		const fields = fieldsSummary(u, titleField);
		if (fields) return fields;
		const title = titleOf(u, titleField);
		if (title) return title;
		// One field adds a level, not information: `{ minVariantPrice: … }` reads as its price.
		// A name pinned to a version is the name, not a level: `{ tinyexec: "^1.0.1" }` reads as tinyexec.
		if (
			keys.length === 1
			&& depth < 8
			&& !(typeof single === 'string' && isVersionSpec(single))
		)
			return summarize(single, titleField, locale, depth + 1);
		return preview(u) ?? UNSUMMARIZED;
	}
	return String(u);
}

/**
 * Lists one or two short plain values with their keys, `type: string, format: uri`, unless a key
 * names the object (`{name: Ann}` reads as `Ann`). A bare `string` wouldn't say what it is.
 */
export function fieldsSummary(
	o: unknown,
	titleField?: string
): string | undefined {
	if (!isPlainObject(o)) return undefined;
	const keys = Object.keys(o);
	if (
		keys.length === 0
		|| keys.length > 2
		|| !keys.every(
			(k) =>
				k !== titleField
				&& titleRank(k) < 2
				&& isPrimitive(o[k])
				&& o[k] !== null
				&& String(o[k]).length <= PREVIEW_VALUE
				&& !(typeof o[k] === 'string' && isVersionSpec(o[k]))
		)
	)
		return undefined;
	return keys.map((k) => `${k}: ${String(o[k])}`).join(', ');
}

/** Limits how much of a short value fits in a summary, which also labels a table cell. */
const PREVIEW_VALUE = 24;
const PREVIEW_VALUES = 3;
const PREVIEW_LENGTH = 40;

/**
 * Lists up to three short primitive values, for objects with no title field: "14 Main St · Prague · CZ",
 * "visa · 8735 · 12/27". Stops before one that would run the summary past about 40 characters.
 */
function preview(o: Record<string, unknown>): string | undefined {
	// Names pinned to versions say who, not which version: `tinyexec, keyv`.
	const entries = Object.entries(o);
	const versions =
		entries.length > 0
		&& entries.every(([, v]) => typeof v === 'string' && isVersionSpec(v));
	const parts: string[] = [];
	let length = 0;
	for (const v of versions ? Object.keys(o) : Object.values(o)) {
		const t = asTitle(v);
		if (!t || t.length > PREVIEW_VALUE) continue;
		const grown = length + (parts.length ? 3 : 0) + t.length;
		if (grown > PREVIEW_LENGTH) break;
		parts.push(t);
		length = grown;
		if (parts.length === PREVIEW_VALUES) break;
	}
	if (!parts.length) return undefined;
	// What the glimpse leaves out, counted: `USD · 170 · 102 +3`.
	const more = entries.length - parts.length;
	return parts.join(versions ? ', ' : ' · ') + (more ? ` +${more}` : '');
}

/**
 * Stands for the summary of an object with nothing short to show. A table cell puts its own braces around a
 * summary, so it is no `{…}` of its own.
 */
export const UNSUMMARIZED = '…';

/** Lists the last words of a key whose value is a person: `customer`, `assignee`, `orderOwner`. */
const PERSON_WORDS = new Set([
	'customer',
	'client',
	'user',
	'member',
	'person',
	'employee',
	'manager',
	'author',
	'owner',
	'assignee',
	'reporter',
	'contact',
	'sender',
	'recipient',
	'buyer',
	'seller'
]);

/**
 * Tells whether a field holds a person, by the last word of its key. Not a title: a customer doesn't name
 * the order it's on. Its values are names, which grow with the data however few a file holds.
 */
export const holdsPerson = (key: string) =>
	PERSON_WORDS.has(keyWords(key).at(-1) ?? '');

const asTitle = (v: unknown) =>
	(typeof v === 'string' && v.trim() && v.length <= 40) || typeof v === 'number'
		? String(v)
		: undefined;

/** An object with more fields than this is a record that has an image, not an image. */
const MAX_IMAGE_FIELDS = 6;

/**
 * Finds the field holding the image an object wraps, `{ url, width, height, alt }` as schema.org,
 * Shopify and Contentful write one, or `{ path, backgroundColor }`: the only field that reads as
 * an image, beside plain values that describe it. An object with a title (a product with its
 * image) is named by that instead; one with several images (a set of sizes) has no one to show.
 * `key`, the object's own (`featuredImage`), says an address without an image's extension is one.
 */
export function imageField(o: unknown, key?: string): string | undefined {
	if (!isPlainObject(o)) return undefined;
	const entries = Object.entries(o);
	// Named, handled or coded (a product's name, a user's login, a SKU); an id or a type
	// (schema.org's `@type`, Strapi's `id`) an image has too.
	const named = entries.some(([k, v]) => titleRank(k) >= 3 && asTitle(v));
	if (entries.length > MAX_IMAGE_FIELDS || named) return undefined;
	let found: string | undefined;
	for (const [k, v] of entries) {
		if (!isPrimitive(v)) return undefined;
		if (
			typeof v !== 'string'
			|| formatValue(key ? `${key}.${k}` : k, v, o).kind !== 'image'
		)
			continue;
		if (found !== undefined) return undefined;
		found = k;
	}
	return found;
}

/**
 * Finds the field a person would use to name this object, if it has a short one.
 * `field` (the `title` option) wins when it holds text or a number, at any length; ties go to the
 * earlier key. `minRank` passes over keys that rank lower (`titleRank`), such as a category.
 */
export function titleOf(
	o: Record<string, unknown>,
	field?: string,
	minRank = 1
): string | undefined {
	if (field) {
		const v = o[field];
		if ((typeof v === 'string' && v.trim()) || typeof v === 'number')
			return String(v);
	}
	let best: string | undefined;
	let bestRank = minRank - 1;
	for (const [k, v] of Object.entries(o)) {
		const rank = titleRank(k);
		if (rank <= bestRank) continue;
		const t = asTitle(v);
		if (t) [best, bestRank] = [t, rank];
	}
	return best;
}
