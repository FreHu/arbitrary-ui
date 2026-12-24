// Resolves JSON Schema $ref targets.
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

/** Finds the schemas inside `doc`, itself among them, that say their own address (`$id`, draft 4's `id`). */
function idsIn(doc: unknown): Map<string, unknown> {
	const out = new Map<string, unknown>();
	const walk = (v: unknown, depth: number) => {
		if (depth > 64) return;
		if (Array.isArray(v)) for (const x of v) walk(x, depth + 1);
		if (!isPlainObject(v)) return;
		const id = v.$id ?? v.id;
		const url = typeof id === 'string' ? webAddress(id) : undefined;
		if (url && !out.has(url)) out.set(url, v);
		for (const [k, x] of Object.entries(v))
			if (!HOLDS_DATA.has(k)) walk(x, depth + 1);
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
	const parsed = parsedFiles({ '': schema, ...files });
	const ids = new Set(
		Object.values(parsed).flatMap((d) => [...idsIn(d).keys()])
	);
	const out = new Set<string>();
	for (const [from, doc] of Object.entries(parsed))
		mapRefs(doc, (ref) => {
			const c = canonicalRef(from, ref);
			const file = (c ?? ref).split('#')[0];
			if (file && !Object.hasOwn(files, file) && !ids.has(file)) out.add(file);
			return ref;
		});
	return [...out];
}

/** Copies `v` with each `$ref` as `ref` gives it, left out where that gives undefined. */
function mapRefs(
	v: unknown,
	ref: (ref: string) => string | undefined,
	depth = 0
): unknown {
	if (depth > 64) return v;
	if (Array.isArray(v)) return v.map((x) => mapRefs(x, ref, depth + 1));
	if (!isPlainObject(v)) return v;
	return Object.fromEntries(
		Object.entries(v).flatMap(([k, x]) => {
			if (k !== '$ref' || typeof x !== 'string')
				return [[k, mapRefs(x, ref, depth + 1)]];
			const to = ref(x);
			return to === undefined ? [] : [[k, to]];
		})
	);
}

/**
 * Copies `doc` (the file at `from`) without the `$ref`s that reach nothing: a missing file, a pointer to
 * nowhere. A validator then checks nothing there, rather than failing on them. The others are written as
 * `write` gives the canonical one.
 */
export const withoutDeadRefs = (
	v: unknown,
	from: string,
	target: (ref: string) => unknown,
	write: (canonical: string) => string
): unknown =>
	mapRefs(v, (ref) => {
		const c = canonicalRef(from, ref);
		return c === undefined || target(c) === undefined ? undefined : write(c);
	});

/** Copies `doc` with each `$ref` canonical (canonicalRef), so it resolves the same from any file. */
export const withCanonicalRefs = (v: unknown, from: string): unknown =>
	mapRefs(v, (ref) => canonicalRef(from, ref) ?? ref);

/**
 * Gives a schema and the files beside it with every `$ref` canonical, and what a canonical
 * reference (`file#pointer`, the file by path from the schema's folder) points to.
 */
export function schemaDocs(
	schema: unknown,
	files: Record<string, unknown> = {}
): { root: unknown; target: (ref: string) => unknown } {
	const docs = new Map<string, unknown>([['', withCanonicalRefs(schema, '')]]);
	for (const [path, doc] of Object.entries(files))
		docs.set(path, withCanonicalRefs(doc, path));
	// What says its own address is found by it: the schema itself, and those a file holds.
	for (const doc of [...docs.values()])
		for (const [id, node] of idsIn(doc)) if (!docs.has(id)) docs.set(id, node);
	const target = (ref: string) => {
		const hash = ref.indexOf('#');
		if (hash < 0) return undefined;
		return pointer(docs.get(ref.slice(0, hash)), `#${ref.slice(hash + 1)}`);
	};
	return { root: docs.get(''), target };
}

function pointer(root: unknown, ref: string): unknown {
	const segments = pointerSegments(ref);
	return segments && valueAtPointer(root, segments)?.value;
}
