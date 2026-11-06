// Wrappers that stand between a reader and the data, replaced by what they wrap before anything
// is shown: database type wrappers become their value, GraphQL connections their list,
// key/value lists an object.
import { connectionItems } from './graphql';
import { isPlainObject } from './guards';
import { NOT_TYPED, typedValue } from './typed';

/** The two fields of a pair: HTTP headers in HAR, AWS tags, .NET dictionaries, attributes. */
const PAIR_FIELDS = [
	['key', 'value'],
	['name', 'value'],
	['Key', 'Value'],
	['Name', 'Value'],
	['k', 'v']
];
/** Past this many, a list of pairs is data to sort and filter, so it stays a table. */
const MAX_PAIRS = 100;

/**
 * `[{ key: "Accept", value: "*\/*" }, …]` as `{ Accept: "*\/*", … }`. Only when every item is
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

/** What a wrapper stands for, or NOT_TYPED when `v` isn't one; a typed null is null. */
function replacement(v: unknown): unknown {
	const typed = typedValue(v);
	if (typed !== NOT_TYPED) return typed;
	return connectionItems(v) ?? pairsObject(v) ?? NOT_TYPED;
}

/** Copies the document with each wrapper replaced; nothing to replace, no copy. */
export function normalize(root: unknown): unknown {
	// Past this, nesting is left as it is rather than risk the stack; wrappers are never this deep.
	const MAX_DEPTH = 500;
	const fix = (v: unknown, depth = 0): unknown => {
		if (depth > MAX_DEPTH) return v;
		const r = replacement(v);
		if (r !== NOT_TYPED) return fix(r, depth + 1);
		if (Array.isArray(v)) {
			let changed = false;
			const out = v.map((x) => {
				const y = fix(x, depth + 1);
				if (y !== x) changed = true;
				return y;
			});
			return changed ? out : v;
		}
		if (!isPlainObject(v)) return v;
		let changed = false;
		const out: Record<string, unknown> = {};
		for (const [k, x] of Object.entries(v)) {
			const y = fix(x, depth + 1);
			if (y !== x) changed = true;
			out[k] = y;
		}
		return changed ? out : v;
	};
	return fix(root);
}
