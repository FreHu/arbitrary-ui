import { isPlainObject } from './guards';
import { t } from '../i18n/language.svelte';

/**
 * Describes references inside a document, of three kinds:
 * - JSON Pointer (OpenAPI, JSON Schema): `{ "$ref": "#/components/schemas/Order" }` points at
 *   another place in the same document.
 * - .NET reference preservation (System.Text.Json `ReferenceHandler.Preserve`, Newtonsoft
 *   `PreserveReferencesHandling`): an object carries `"$id": "1"`, and every later occurrence
 *   is `{ "$ref": "1" }`; lists come wrapped as `{ "$id": "2", "$values": [...] }`.
 * - JSON-LD node references: a node carries `"@id": "#org"` (an IRI), and `{ "@id": "#org" }`
 *   alone elsewhere refers to it.
 */

/** Returns the `$ref` or JSON-LD `@id` of an object that is only a reference, else undefined. */
export function refOf(v: unknown): string | undefined {
	if (!isPlainObject(v)) return undefined;
	const keys = Object.keys(v);
	if (keys.length !== 1) return undefined;
	const ref = keys[0] === '$ref' || keys[0] === '@id' ? v[keys[0]] : undefined;
	return typeof ref === 'string' ? ref : undefined;
}

/** Returns a JSON-LD node's `@id`, when it says more than its id. */
const nodeId = (o: Record<string, unknown>): string | undefined =>
	typeof o['@id'] === 'string' && Object.keys(o).length > 1
		? o['@id']
		: undefined;

/** Shows an id: .NET's bare numbers as `#3`, an IRI as written. */
export const idLabel = (id: string) => (isDotnetId(id) ? `#${id}` : id);

export interface Resolved {
	found: boolean;
	value?: unknown;
	/** Names the link briefly: the pointer's last segment, or `#1` for a .NET id. */
	label: string;
	/** Marks a ref to another file or URL: nothing here to open. */
	external?: boolean;
	/** Holds where a pointer's target sits in the document. */
	path?: string[];
}

/** Splits an RFC 6901 pointer in a URI fragment into its segments: `#/paths/~1orders/get` → ['paths', '/orders', 'get']. */
export function pointerSegments(ref: string): string[] | undefined {
	if (!ref.startsWith('#')) return undefined;
	let p = ref.slice(1);
	try {
		p = decodeURIComponent(p);
	} catch {
		// A stray % stays as written.
	}
	if (p === '') return [];
	if (!p.startsWith('/')) return undefined;
	return p
		.slice(1)
		.split('/')
		.map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
}

/** Names a ref briefly without resolving it: `Order` for a pointer, `#1` for a .NET id. */
export function refLabel(ref: string): string {
	const segments = pointerSegments(ref);
	if (segments) return segments.at(-1) ?? t('value.refDocument');
	return isDotnetId(ref) ? `#${ref}` : ref;
}

export function resolveRef(
	ref: string,
	root: unknown,
	ids: Map<string, unknown>
): Resolved {
	if (ids.has(ref))
		return {
			found: true,
			value: ids.get(ref),
			label: idLabel(ref)
		};
	const segments = pointerSegments(ref);
	if (!segments) {
		const external = /[#/:.]/.test(ref);
		return {
			found: false,
			label: external ? ref : `#${ref}`,
			external
		};
	}
	let at: unknown = root;
	for (const s of segments) {
		if (Array.isArray(at) && /^\d+$/.test(s)) at = at[Number(s)];
		else if (isPlainObject(at) && Object.hasOwn(at, s)) at = at[s];
		else return { found: false, label: segments.at(-1) ?? ref };
	}
	return {
		found: true,
		value: at,
		label: segments.at(-1) ?? t('value.refDocument'),
		path: segments
	};
}

/**
 * Makes .NET preserved references readable: `{ "$id", "$values": [...] }` becomes the list
 * itself, and `ids` maps each `$id` to its object (or list) for `{ "$ref": "1" }` to find.
 * Each JSON-LD node goes in `ids` by its `@id` too, the first where one is written twice.
 * Documents without either come back as they are, uncopied.
 */
export function normalizeRefs(root: unknown): {
	value: unknown;
	ids: Map<string, unknown>;
} {
	const ids = new Map<string, unknown>();
	if (!hasIds(root)) return { value: root, ids };
	// A stack, not recursion: nesting can be thousands deep. Children are rewritten in place
	// of a copy, so the original document stays untouched.
	const fix = (v: unknown): unknown => {
		if (Array.isArray(v)) return v.slice();
		if (!isPlainObject(v)) return v;
		if (Array.isArray(v.$values) && isIdOnly(v)) {
			const list = v.$values.slice();
			if (isDotnetId(v.$id)) ids.set(v.$id, list);
			return list;
		}
		const copy = { ...v };
		if (isDotnetId(v.$id)) ids.set(v.$id, copy);
		const node = nodeId(v);
		if (node !== undefined && !ids.has(node)) ids.set(node, copy);
		return copy;
	};
	const value = fix(root);
	const stack: unknown[] = [value];
	while (stack.length) {
		const node = stack.pop();
		if (Array.isArray(node)) {
			for (let i = 0; i < node.length; i++)
				stack.push((node[i] = fix(node[i])));
		} else if (isPlainObject(node)) {
			for (const k of Object.keys(node)) stack.push((node[k] = fix(node[k])));
		}
	}
	return { value, ids };
}

/** .NET numbers its ids "1", "2", …; JSON Schema's `$id` is a URI and is left alone. */
export const isDotnetId = (v: unknown): v is string =>
	typeof v === 'string' && /^\d+$/.test(v);

const isIdOnly = (o: Record<string, unknown>) =>
	Object.keys(o).every((k) => k === '$id' || k === '$values');

/** Tells whether any object has a .NET `$id` ("1", "2", …) or a JSON-LD node id, looking at the first nodes only. */
function hasIds(root: unknown): boolean {
	let budget = 20000;
	const stack = [root];
	while (stack.length && budget-- > 0) {
		const v = stack.pop();
		if (Array.isArray(v)) stack.push(...v.slice(0, 200));
		else if (isPlainObject(v)) {
			if (isDotnetId(v.$id) || nodeId(v) !== undefined) return true;
			stack.push(...Object.values(v));
		}
	}
	return false;
}
