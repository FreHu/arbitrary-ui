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
import { parseJson } from '../json';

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
 * turn, by path from the schema's folder. `read` takes such a path and gives the file's text,
 * or undefined when it can't be read or lies outside what the host lets it read. URLs and
 * absolute paths are left alone: the page fetches nothing.
 */
export async function schemaFiles(
	text: string | undefined,
	read: (path: string) => Promise<string | undefined>
): Promise<Record<string, string>> {
	const out: Record<string, string> = {};
	let root: unknown;
	try {
		root = text?.trim() ? parseJson(text) : undefined;
	} catch {
		return out;
	}
	const queue = fileRefs(root, '');
	const tried = new Set<string>();
	while (queue.length && tried.size < MAX_FILES) {
		const path = queue.shift()!;
		if (tried.has(path)) continue;
		tried.add(path);
		const t = await read(path);
		if (t === undefined) continue;
		setOwn(out, path, t);
		try {
			queue.push(...fileRefs(parseJson(t), path));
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
 * file's folder. Undefined for a URL or an absolute path.
 */
export function canonicalRef(from: string, ref: string): string | undefined {
	const hash = ref.indexOf('#');
	const file = hash < 0 ? ref : ref.slice(0, hash);
	const fragment = canonicalFragment(ref);
	if (!file) return `${from}#${fragment}`;
	if (hasScheme(file) || /^[/\\]|\\/.test(file)) return undefined;
	try {
		return `${normalize(decodeURI(folderPrefix(from) + file))}#${fragment}`;
	} catch {
		return undefined;
	}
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
	const out = new Set<string>();
	for (const [from, doc] of Object.entries(parsed))
		mapRefs(doc, (ref) => {
			const c = canonicalRef(from, ref);
			const file = (c ?? ref).split('#')[0];
			if (file && !Object.hasOwn(files, file)) out.add(file);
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
 * Copies `doc` (the file at `from`) without the `$ref`s that reach nothing: a missing file, a URL, a
 * pointer to nowhere. A validator then checks nothing there, rather than failing on them.
 */
export const withoutDeadRefs = (
	v: unknown,
	from: string,
	target: (ref: string) => unknown
): unknown =>
	mapRefs(v, (ref) => {
		const c = canonicalRef(from, ref);
		if (c === undefined || target(c) === undefined) return undefined;
		const hash = ref.indexOf('#');
		return hash < 0 ? ref : `${ref.slice(0, hash)}#${canonicalFragment(ref)}`;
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
