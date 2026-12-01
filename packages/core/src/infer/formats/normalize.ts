// Replaces wrappers that stand between a reader and the data with what they wrap before anything
// is shown: database type wrappers become their value, GraphQL connections their list, OData's
// Atom entries the record they carry, key/value lists an object.
import { connectionItems } from './graphql';
import { atomEntryRecord } from './odata';
import { mapChildren } from '../children';
import { isPlainObject } from '../guards';
import { NOT_TYPED, typedValue } from './typed';
import type { Path } from '../aui';

/** Names the two fields of a pair: HTTP headers in HAR, AWS tags, .NET dictionaries, attributes. */
const PAIR_FIELDS = [
	['key', 'value'],
	['name', 'value'],
	['Key', 'Value'],
	['Name', 'Value'],
	['k', 'v']
];
/** Sets the size past which a list of pairs is data to sort and filter, so it stays a table. */
const MAX_PAIRS = 100;

/**
 * Turns `[{ key: "Accept", value: "*\/*" }, …]` into `{ Accept: "*\/*", … }`. Only when every item is
 * exactly such a pair with a text key, and no key repeats: two `Set-Cookie` headers would
 * otherwise lose one.
 */
export function pairsObject(v: unknown): Record<string, unknown> | undefined {
	if (!Array.isArray(v) || !v.length || v.length > MAX_PAIRS) return undefined;
	const first = v[0];
	if (!isPlainObject(first)) return undefined;
	const fields = PAIR_FIELDS.find(([k, val]) => k in first && val in first);
	if (!fields) return undefined;
	const [k, val] = fields;
	const seen = new Set<string>();
	const entries: [string, unknown][] = [];
	for (const item of v) {
		if (!isPlainObject(item) || Object.keys(item).length !== 2)
			return undefined;
		const key = item[k];
		if (typeof key !== 'string' || !(val in item) || seen.has(key))
			return undefined;
		seen.add(key);
		entries.push([key, item[val]]);
	}
	// A `__proto__` key stays a field, where assigning it would set the prototype.
	return Object.fromEntries(entries);
}

/** Returns what a wrapper stands for, or NOT_TYPED when `v` isn't one; a typed null is null. */
function replacement(v: unknown, key: string | undefined): unknown {
	const typed = typedValue(v, key);
	if (typed !== NOT_TYPED) return typed;
	return (
		connectionItems(v) ?? pairsObject(v) ?? atomEntryRecord(v) ?? NOT_TYPED
	);
}

/** Holds how deep in a wrapper the value standing for one of its parts is looked for. */
const WRAPPER_DEPTH = 4;

/**
 * Finds the steps from `v` to the part of it a replacement shows as `target`: the same object (a
 * Firestore field's wrapper, a GraphQL edge's node), or for a value that isn't one, the value of a
 * pair whose key is `key`, else a field named `key`. Undefined when the wrapper doesn't hold it as such
 * (a Firestore document's `id`, cut from its `name`).
 */
function stepsTo(
	v: unknown,
	target: unknown,
	key?: string | number
): Path | undefined {
	if (typeof target === 'object' && target !== null) {
		const seek = (x: unknown, depth: number): Path | undefined => {
			if (x === target) return [];
			if (depth >= WRAPPER_DEPTH || typeof x !== 'object' || x === null)
				return undefined;
			for (const [k, child] of Object.entries(x)) {
				const below = seek(child, depth + 1);
				if (below) return [Array.isArray(x) ? Number(k) : k, ...below];
			}
			return undefined;
		};
		const found = seek(v, 0);
		if (found) return found;
	}
	if (typeof key !== 'string') return undefined;
	if (Array.isArray(v)) {
		const fields = PAIR_FIELDS.find(([k]) => isPlainObject(v[0]) && k in v[0]);
		const i = fields
			? v.findIndex((item) => isPlainObject(item) && item[fields[0]] === key)
			: -1;
		return i < 0 ? undefined : [i, fields![1]];
	}
	return isPlainObject(v) && Object.hasOwn(v, key) ? [key] : undefined;
}

/**
 * Follows `v` through the wrappers normalize replaces it with, as far as the replacement is a part of
 * it: the steps taken, the part reached, and what it shows as where that is a new value (a Firestore
 * document, a list of pairs made an object).
 */
function unwrapped(v: unknown, key: string | undefined) {
	const steps: (string | number)[] = [];
	for (let depth = 0; depth < 50; depth++) {
		const r = replacement(v, key);
		if (r === NOT_TYPED) return { steps, raw: v, shown: v };
		const into = stepsTo(v, r);
		if (!into) return { steps, raw: v, shown: r };
		steps.push(...into);
		v = r;
	}
	return { steps, raw: v, shown: v };
}

const startsWith = (path: Path, prefix: Path, at: number) =>
	prefix.every((p, i) => path[at + i] === p);

/**
 * Turns a path in the document as shown (normalize's copy) into the path in the document as read,
 * as far as the read one holds it: `documents[3].items` is `documents[3].fields.items` in a Firestore
 * export. From a step it can't follow on (a document's `id`, made from its `name`; a row of a
 * comparison, which no one file has), the rest stays as given: the text is then found as far as it
 * holds the path, as it always was.
 */
export function readPath(root: unknown, shown: Path): Path {
	const out: (string | number)[] = [];
	let v = root;
	let key: string | undefined;
	for (const [i, k] of shown.entries()) {
		const u = unwrapped(v, key);
		out.push(...u.steps);
		const child = (u.shown as Record<string | number, unknown> | null)?.[k];
		const held = typeof u.raw === 'object' && u.raw !== null && k in u.raw;
		// A step the shown value lacks and the read one has: the path names the document as read already
		// (the outline's, the diagram's).
		const steps =
			u.shown === u.raw || child === undefined
				? held && [k]
				: stepsTo(u.raw, child, k);
		if (!steps) return [...out, ...shown.slice(i)];
		out.push(...steps);
		v = valueAt(u.raw, steps);
		if (typeof k === 'string') key = k;
	}
	return out;
}

/** Turns a path in the document as read into the path in the document as shown: readPath's way back. */
export function shownPath(root: unknown, read: Path): Path {
	const out: (string | number)[] = [];
	let v = root;
	let key: string | undefined;
	let at = 0;
	while (at < read.length) {
		const u = unwrapped(v, key);
		if (!startsWith(read, u.steps, at)) return out;
		at += u.steps.length;
		if (at >= read.length) return out;
		const next =
			u.shown === u.raw
				? { k: read[at], steps: [read[at]] }
				: shownChild(u.raw, u.shown, read, at);
		if (!next) return out;
		out.push(next.k);
		v = valueAt(u.raw, next.steps);
		at += next.steps.length;
		if (typeof next.k === 'string') key = next.k;
	}
	return out;
}

/**
 * Finds which part of a new value `shown`, made from wrapper `raw`, the read path goes on into at `at`:
 * an object or list by being one of the parts the path passes (one lookup each, so a connection of
 * thousands of edges isn't searched once per edge), a plain value by stepsTo.
 */
function shownChild(
	raw: unknown,
	shown: unknown,
	read: Path,
	at: number
): { k: string | number; steps: Path } | undefined {
	if (typeof shown !== 'object' || shown === null) return undefined;
	const entries = Object.entries(shown);
	const keyOf = (k: string) => (Array.isArray(shown) ? Number(k) : k);
	for (let d = 1; d <= WRAPPER_DEPTH && at + d <= read.length; d++) {
		const part = valueAt(raw, read.slice(at, at + d));
		if (typeof part !== 'object' || part === null) continue;
		const found = entries.find(([, child]) => child === part);
		if (found) return { k: keyOf(found[0]), steps: read.slice(at, at + d) };
	}
	if (Array.isArray(shown)) return undefined;
	for (const [k, child] of entries) {
		if (typeof child === 'object' && child !== null) continue;
		const steps = stepsTo(raw, child, k);
		if (steps?.length && startsWith(read, steps, at)) return { k, steps };
	}
	return undefined;
}

/** Finds the value at `path` inside `v`, or undefined. */
function valueAt(v: unknown, path: Path): unknown {
	for (const k of path) {
		if (typeof v !== 'object' || v === null) return undefined;
		v = (v as Record<string | number, unknown>)[k];
	}
	return v;
}

/** Copies the document with each wrapper replaced; nothing to replace, no copy. */
export function normalize(root: unknown): unknown {
	// Past this, nesting is left as it is rather than risk the stack; wrappers are never this deep.
	const MAX_DEPTH = 500;
	// `key`: the nearest field name, an array's items taking their array's.
	const fix = (v: unknown, depth = 0, key?: string): unknown => {
		if (depth > MAX_DEPTH) return v;
		const r = replacement(v, key);
		if (r !== NOT_TYPED) return fix(r, depth + 1, key);
		return mapChildren(v, (x, k) =>
			fix(x, depth + 1, typeof k === 'string' ? k : key)
		);
	};
	return fix(root);
}
