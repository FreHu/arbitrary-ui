import { copyKeepingWritten } from '../values/written-digits';
import { isPlainObject, pointerSegments, valueAtPointer } from '../guards';
import { canonicalRef, webAddress } from './schema-refs';
import { t } from '../../i18n/language.svelte';

/**
 * Describes references inside a document, of three kinds:
 * - JSON Pointer (OpenAPI, JSON Schema): `{ "$ref": "#/components/schemas/Order" }` points at
 *   another place in the same document.
 * - .NET reference preservation (System.Text.Json `ReferenceHandler.Preserve`, Newtonsoft
 *   `PreserveReferencesHandling`): an object carries `"$id": "1"`, and every later occurrence
 *   is `{ "$ref": "1" }`; lists come wrapped as `{ "$id": "2", "$values": [...] }`.
 * - JSON-LD node references: a node carries `"@id": "#org"` (an IRI), and `{ "@id": "#org" }`
 *   alone elsewhere refers to it.
 * - Apollo Client's normalized cache: an object holding `ROOT_QUERY` keeps each object under its
 *   `Type:id` key, and `{ "__ref": "Type:id" }` elsewhere refers to it.
 */

/** Lists the keys an object made only of a reference has: `$ref`, JSON-LD's `@id`, Apollo's `__ref`. */
const REF_KEYS = new Set(['$ref', '@id', '__ref']);

/** Returns the `$ref`, JSON-LD `@id` or Apollo `__ref` of an object that is only a reference, else undefined. */
export function refOf(v: unknown): string | undefined {
	if (!isPlainObject(v)) return undefined;
	const keys = Object.keys(v);
	if (keys.length !== 1) return undefined;
	const ref = REF_KEYS.has(keys[0]) ? v[keys[0]] : undefined;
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
	/** Marks a ref to another file or URL; unset, a missing one points to a place this document lacks. */
	external?: boolean;
	/** Holds the file in the folder an external ref points into, and where in it (fileRef). */
	file?: FileRef;
	/** Holds where a pointer's target sits in the document. */
	path?: string[];
}

/** Describes a reference to a file beside the document: its path from the document's folder, and the place in it. */
export interface FileRef {
	path: string;
	pointer: string[];
}

/**
 * Reads a reference to a file in the document's folder (`./defs/common.json#/$defs/Money`,
 * `order.yaml`) as that file's path from the document's folder and the pointer into it. Undefined
 * for a place in this document, a URL, an absolute path, or a fragment that isn't a JSON Pointer.
 */
export function fileRef(ref: string): FileRef | undefined {
	if (!refersElsewhere(ref)) return undefined;
	const c = canonicalRef('', ref);
	if (c === undefined || webAddress(c)) return undefined;
	const hash = c.indexOf('#');
	const path = c.slice(0, hash);
	const pointer = pointerSegments(c.slice(hash));
	return path && pointer ? { path, pointer } : undefined;
}

/**
 * Tells whether a reference names another file or a URL (`common.json#/Address`), not a place in
 * this document: a JSON Pointer or anchor (`#…`) or a .NET id (`3`).
 */
export const refersElsewhere = (ref: string) =>
	!ref.startsWith('#') && /[#/:.]/.test(ref);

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
		const external = refersElsewhere(ref);
		const file = fileRef(ref);
		return {
			found: false,
			label: external || ref.startsWith('#') ? ref : `#${ref}`,
			external,
			...(file && { file })
		};
	}
	const hit = valueAtPointer(root, segments);
	if (!hit)
		return { found: false, label: segments.at(-1) ?? ref, external: false };
	return {
		found: true,
		value: hit.value,
		label: segments.at(-1) ?? t('value.refDocument'),
		path: segments
	};
}

/**
 * Makes .NET preserved references readable: `{ "$id", "$values": [...] }` becomes the list
 * itself, and `ids` maps each `$id` to its object (or list) for `{ "$ref": "1" }` to find.
 * Each JSON-LD node goes in `ids` by its `@id` too, the first where one is written twice, and each
 * object of an Apollo cache by its key.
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
		if (Array.isArray(v)) return copyKeepingWritten(v);
		if (!isPlainObject(v)) return v;
		if (Array.isArray(v.$values) && isIdOnly(v)) {
			const list = copyKeepingWritten(v.$values);
			if (isDotnetId(v.$id)) ids.set(v.$id, list);
			return list;
		}
		const copy = copyKeepingWritten(v);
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
			const cache = isApolloCache(node);
			for (const k of Object.keys(node)) {
				stack.push((node[k] = fix(node[k])));
				if (cache && !ids.has(k)) ids.set(k, node[k]);
			}
		}
	}
	return { value, ids };
}

/** .NET numbers its ids "1", "2", …; JSON Schema's `$id` is a URI and is left alone. */
export const isDotnetId = (v: unknown): v is string =>
	typeof v === 'string' && /^\d+$/.test(v);

/** Tells whether an object is Apollo Client's normalized cache: it holds the `ROOT_QUERY` object. */
const isApolloCache = (o: Record<string, unknown>) =>
	isPlainObject(o.ROOT_QUERY);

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
			if (isDotnetId(v.$id) || nodeId(v) !== undefined || isApolloCache(v))
				return true;
			stack.push(...Object.values(v));
		}
	}
	return false;
}
