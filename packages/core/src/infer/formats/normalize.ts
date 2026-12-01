// Replaces wrappers that stand between a reader and the data with what they wrap before anything
// is shown: database type wrappers become their value, GraphQL connections their list, OData's
// Atom entries the record they carry, key/value lists an object.
import { connectionItems } from './graphql';
import { atomEntryRecord } from './odata';
import { mapChildren } from '../children';
import { isPlainObject } from '../guards';
import { NOT_TYPED, typedValue } from './typed';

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
