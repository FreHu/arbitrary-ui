// Resolves JSON Schema $ref targets.
import { dereference, type Schema } from '@cfworker/json-schema';
import { setOwn } from '../record';
import {
	folderPrefix,
	hasScheme,
	isPlainObject,
	pointerOf,
	pointerSegments,
	resolvedSegments,
	valueAtPointer
} from '../guards';
import { parseJson, stringify } from '../json';

/**
 * Tells whether every form of a `oneOf` or `anyOf` is one named word (`{ "const": "AT" }`): a list of the
 * values allowed, however long, and no forms to tell apart or to check a value against one by one.
 */
export const isListOfWords = (alt: unknown[]) =>
	alt.length > 0
	&& alt.every(
		(a) => isPlainObject(a) && 'const' in a && typeof a.const === 'string'
	);

/** Lists the sites schemas are named at by `http:` addresses, from before they had `https:` ones. */
const SECURE_NOW =
	/^http:\/\/((?:json|www)\.schemastore\.org|json-schema\.org)(?=\/|$)/i;

/** Gives a schema's address on the web as it is asked for, without its fragment; undefined for what is none. */
export function webAddress(s: string): string | undefined {
	if (!/^https?:\/\//i.test(s)) return undefined;
	try {
		const url = new URL(s.replace(SECURE_NOW, 'https://$1'));
		url.hash = '';
		return url.href;
	} catch {
		return undefined;
	}
}

/** Keeps the files that parse; one that doesn't leaves its references unresolved. */
export function parsedFiles(
	files: Record<string, string>
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [path, text] of Object.entries(files))
		try {
			setOwn(out, path, parseJson(text));
		} catch {
			// Left out: its $refs resolve to nothing, as a missing file's do.
		}
	return out;
}

/** Limits the files a schema's references reach, counting through each other. */
const MAX_FILES = 32;

/**
 * Collects the texts of the files a schema's `$ref`s reach (`defs.json#/$defs/money`), and theirs in
 * turn, by path from the schema's folder, or by address on the web (webAddress). `read` takes such a path
 * and gives the file's text, or undefined when it can't be read or lies outside what the host lets it
 * read. `readWeb` does so for an address: without it, those are left out, as absolute paths are.
 */
export async function schemaFiles(
	text: string | undefined,
	read: (path: string) => Promise<string | undefined>,
	readWeb?: (url: string) => Promise<string | undefined>
): Promise<Record<string, string>> {
	const out: Record<string, string> = {};
	let root: unknown;
	try {
		root = text?.trim() ? parseJson(text) : undefined;
	} catch {
		return out;
	}
	const queue = fileRefs(root, '');
	// A schema may hold others under their addresses: those are read already.
	const tried = new Set<string>(idsIn(root).keys());
	let left = MAX_FILES;
	while (queue.length && left > 0) {
		const path = queue.shift()!;
		if (tried.has(path)) continue;
		tried.add(path);
		const web = webAddress(path) !== undefined;
		if (web && !readWeb) continue;
		left--;
		const t = await (web ? readWeb! : read)(path);
		if (t === undefined) continue;
		setOwn(out, path, t);
		try {
			const doc = parseJson(t);
			for (const id of idsIn(doc).keys()) tried.add(id);
			queue.push(...fileRefs(doc, path));
		} catch {
			// A file that doesn't parse adds no references.
		}
	}
	return out;
}

/**
 * Turns a path schemaFiles asks for, from the folder of the schema at `schemaPath` (`schemas/orders.json`)
 * into one from the folder that holds it: `defs.json` → `schemas/defs.json`.
 */
export const besideSchema = (schemaPath: string, path: string) =>
	normalize(folderPrefix(schemaPath) + path);

/** Resolves `..` in a path (`a/b/../c.json` → `a/c.json`); one past the start stays, for the host to refuse or allow. */
const normalize = (path: string): string =>
	resolvedSegments(path, true)!.join('/');

/**
 * Gives a reference's fragment as the resolver registers its targets: a pointer decoded as RFC 6901
 * says (`%2F` separates keys) and written again with `~1` for a `/` inside a key.
 */
function canonicalFragment(ref: string): string {
	const hash = ref.indexOf('#');
	if (hash < 0) return '';
	const segments = pointerSegments(ref.slice(hash));
	return segments
		? pointerOf(segments).replace(/%/g, '%25')
		: ref.slice(hash + 1);
}

/**
 * Rewrites a reference in the file at `from` ('' the schema itself, or the data file whose `$ref`s
 * these are) as one the resolver reads anywhere: `file#pointer`, the file by path from that first
 * file's folder, or by its address where it or the file it is in is on the web. Undefined for an
 * absolute path, and for an address of another kind.
 */
export function canonicalRef(from: string, ref: string): string | undefined {
	const hash = ref.indexOf('#');
	const file = hash < 0 ? ref : ref.slice(0, hash);
	const fragment = canonicalFragment(ref);
	if (!file) return `${from}#${fragment}`;
	const web =
		webAddress(file) ?? (hasScheme(file) ? undefined : besideWeb(from, file));
	if (web) return `${web}#${fragment}`;
	if (hasScheme(file) || webAddress(from) || /^[/\\]|\\/.test(file))
		return undefined;
	try {
		return `${normalize(decodeURI(folderPrefix(from) + file))}#${fragment}`;
	} catch {
		return undefined;
	}
}

/** Resolves a path in the file at the address `from` against that address; undefined where `from` is none. */
function besideWeb(from: string, path: string): string | undefined {
	if (!webAddress(from)) return undefined;
	try {
		return webAddress(new URL(path, from).href);
	} catch {
		return undefined;
	}
}

/** Lists the keywords whose values are data, not schemas. */
const HOLDS_DATA = new Set(['examples', 'example', 'default', 'const', 'enum']);

/** Lists the keywords that hold schemas by name: below them a key is a field's, a pattern or a definition's, no keyword. */
export const BY_NAME = new Set([
	'properties',
	'patternProperties',
	'dependentSchemas',
	'dependencies',
	'$defs',
	'definitions'
]);

/** Finds the schemas inside `doc`, itself among them, that say their own address (`$id`, draft 4's `id`). */
function idsIn(doc: unknown): Map<string, unknown> {
	const out = new Map<string, unknown>();
	const walk = (v: unknown, depth: number, named = false) => {
		if (depth > 64) return;
		if (Array.isArray(v)) for (const x of v) walk(x, depth + 1);
		if (!isPlainObject(v)) return;
		const id = v.$id ?? v.id;
		const url = typeof id === 'string' ? webAddress(id) : undefined;
		if (url && !out.has(url)) out.set(url, v);
		for (const [k, x] of Object.entries(v))
			if (named || !HOLDS_DATA.has(k))
				walk(x, depth + 1, !named && BY_NAME.has(k));
	};
	walk(doc, 0);
	return out;
}

/**
 * Writes a schema read from the web so that it reads the same from any place: each `$ref` with its whole
 * address, and its own address as its `$id`. Undefined where the text isn't a schema's.
 */
export function schemaFromWeb(text: string, url: string): string | undefined {
	let doc: unknown;
	try {
		doc = parseJson(text);
	} catch {
		return undefined;
	}
	if (!isPlainObject(doc)) return undefined;
	const own = [url, webAddress(String(doc.$id ?? doc.id))];
	const whole = mapRefs(doc, (ref) => {
		const c = canonicalRef(url, ref);
		if (c === undefined) return ref;
		const hash = c.indexOf('#');
		return own.includes(c.slice(0, hash)) ? c.slice(hash) : c.replace(/#$/, '');
	});
	return stringify({ ...(whole as object), $id: url }, '\t');
}

/** Lists the other files the `$ref`s in `doc` (the file at `from`) point to. */
function fileRefs(doc: unknown, from: string): string[] {
	const out = new Set<string>();
	mapRefs(doc, (ref) => {
		const c = canonicalRef(from, ref);
		const file = c?.slice(0, c.indexOf('#'));
		if (file && file !== from) out.add(file);
		return ref;
	});
	return [...out];
}

/**
 * Lists the files `schema`'s `$ref`s reach, and theirs in turn, that aren't among `files` (schemaFiles): what
 * they say is checked nowhere. Empty for a schema that isn't JSON.
 */
export function refsLeftOut(
	schema: string,
	files: Record<string, string>
): string[] {
	const parsed = Object.fromEntries(
		settled(Object.entries(parsedFiles({ '': schema, ...files })))
	);
	const ids = new Set(
		Object.values(parsed).flatMap((d) => [...idsIn(d).keys()])
	);
	const out = new Set<string>();
	for (const doc of Object.values(parsed))
		mapRefs(doc, (ref) => {
			const file = ref.split('#')[0];
			if (file && !Object.hasOwn(files, file) && !ids.has(file)) out.add(file);
			return ref;
		});
	return [...out];
}

/** Copies `v` with each `$ref` as `ref` gives it for the node that has it, left out where that gives undefined. */
function mapRefs(
	v: unknown,
	ref: (ref: string, node: object) => string | undefined,
	depth = 0,
	/** Says how the keys here read: as keywords, as names (BY_NAME), or as a document's that is no schema. */
	keys: 'keywords' | 'names' | 'data' = 'keywords'
): unknown {
	if (depth > 64) return v;
	if (Array.isArray(v))
		return v.map((x) =>
			mapRefs(x, ref, depth + 1, keys === 'data' ? keys : 'keywords')
		);
	if (!isPlainObject(v)) return v;
	return Object.fromEntries(
		Object.entries(v).flatMap(([k, x]) => {
			if (k !== '$ref' || typeof x !== 'string') {
				if (keys === 'keywords' && HOLDS_DATA.has(k)) return [[k, x]];
				let next = keys;
				if (keys === 'names') next = 'keywords';
				else if (keys === 'keywords' && BY_NAME.has(k)) next = 'names';
				return [[k, mapRefs(x, ref, depth + 1, next)]];
			}
			const to = ref(x, v);
			return to === undefined ? [] : [[k, to]];
		})
	);
}

/**
 * Copies a document of schemaDocs without the `$ref`s that reach nothing: a missing file, a pointer to
 * nowhere. A validator then checks nothing there, rather than failing on them. The others are written as
 * `write` gives them.
 */
export const withoutDeadRefs = (
	v: unknown,
	target: (ref: string) => unknown,
	write: (canonical: string) => string
): unknown =>
	mapRefs(v, (ref) => (target(ref) === undefined ? undefined : write(ref)));

/** Copies a document with each `$ref` canonical (canonicalRef), so it resolves the same from any file. */
export const withCanonicalRefs = (v: unknown, from: string): unknown =>
	mapRefs(v, (ref) => canonicalRef(from, ref) ?? ref, 0, 'data');

/**
 * Gives a schema and the files beside it with every `$ref` canonical, and what a canonical
 * reference (`file#pointer`, the file by path from the schema's folder) points to.
 */
export function schemaDocs(
	schema: unknown,
	files: Record<string, unknown> = {}
): {
	root: unknown;
	/** Holds the schema (`''`) and each file, by path or address, and each schema they hold that has an address. */
	docs: ReadonlyMap<string, unknown>;
	target: (ref: string) => unknown;
} {
	const docs = settled([['', schema], ...Object.entries(files)]);
	// What says its own address is found by it: the schema itself, and those a file holds.
	for (const doc of [...docs.values()])
		for (const [id, node] of idsIn(doc)) if (!docs.has(id)) docs.set(id, node);
	const target = (ref: string) => {
		const hash = ref.indexOf('#');
		if (hash < 0) return undefined;
		return pointer(docs.get(ref.slice(0, hash)), `#${ref.slice(hash + 1)}`);
	};
	return { root: docs.get(''), docs, target };
}

/** Registers a file no address is known of, so that a schema's relative `$id` has one to go by. */
const NOWHERE = 'https://schema.invalid/';

/** Tells whether a schema names itself, or one it holds, for a `$ref` to find it by the name rather than its place. */
function namesParts(v: unknown, depth = 0): boolean {
	if (depth > 64) return false;
	if (Array.isArray(v)) return v.some((x) => namesParts(x, depth + 1));
	return (
		isPlainObject(v)
		&& (['$id', 'id', '$anchor', '$dynamicAnchor'].some(
			(k) => typeof v[k] === 'string'
		)
			|| Object.values(v).some((x) => namesParts(x, depth + 1)))
	);
}

/**
 * Copies each document (by its file, `''` the schema's own) with its `$ref`s canonical: by its file's path from
 * the schema's folder, else by the names the schemas give themselves, as JSON Schema says (`$anchor`, an `$id`
 * inside another's). Inside a part with an `$id` of its own the names come first: `#/$defs/x` is that part's.
 */
function settled(files: Iterable<[string, unknown]>): Map<string, unknown> {
	const docs = new Map(
		[...files].map(([file, doc]) => [file, mapRefs(doc, (ref) => ref)])
	);
	const named = [...docs.values()].some((d) => namesParts(d))
		? namedRefs(docs)
		: undefined;
	const out = new Map<string, unknown>();
	for (const [file, doc] of docs)
		out.set(
			file,
			mapRefs(doc, (ref, node) => {
				const byPath = canonicalRef(file, ref);
				const byName = named?.(node);
				if (!byName) return byPath ?? ref;
				if (byName.inPart || byPath === undefined) return byName.ref;
				const hash = byPath.indexOf('#');
				const at = docs.get(byPath.slice(0, hash));
				return pointer(at, byPath.slice(hash)) === undefined
					? byName.ref
					: byPath;
			})
		);
	return out;
}

type Registered = Schema & {
	__absolute_ref__?: string;
	__absolute_uri__?: string;
};

/**
 * Finds what a node's `$ref` names among `docs`, as a canonical reference, and whether the node is in a part
 * with an `$id` of its own. Undefined where two parts have one name.
 */
function namedRefs(docs: ReadonlyMap<string, unknown>) {
	const lookup = Object.create(null) as Record<string, Schema | boolean>;
	const places = new Map<object, string>();
	const place = (v: unknown, at: string) => {
		if (typeof v !== 'object' || v === null || places.has(v)) return;
		places.set(v, at);
		for (const [k, x] of Object.entries(v)) place(x, at + pointerOf([k]));
	};
	try {
		for (const [file, doc] of docs) {
			if (!isPlainObject(doc)) continue;
			dereference(doc, lookup, new URL(file, NOWHERE));
			place(doc, `${file}#`);
		}
	} catch {
		return undefined;
	}
	const roots = new Set<unknown>(docs.values());
	return (node: object) => {
		const { __absolute_ref__: to, __absolute_uri__: own } = node as Registered;
		if (!to) return undefined;
		const [address, fragment = ''] = to.split('#');
		const whole = !fragment || fragment.startsWith('/');
		const at = places.get(Object(lookup[whole ? address : to]) as object);
		if (at === undefined) return undefined;
		const rest = whole ? canonicalFragment(`#${fragment}`) : '';
		const hash = at.indexOf('#');
		const ref =
			at.slice(0, hash + 1) + at.slice(hash + 1).replace(/%/g, '%25') + rest;
		const found = pointer(docs.get(at.slice(0, hash)), ref.slice(hash));
		return found === undefined
			? undefined
			: { ref, inPart: !roots.has(lookup[(own ?? '').split('#')[0]]) };
	};
}

function pointer(root: unknown, ref: string): unknown {
	const segments = pointerSegments(ref);
	return segments && valueAtPointer(root, segments)?.value;
}
