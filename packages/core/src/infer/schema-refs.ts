// Resolves a schema's `$ref`s: the files they reach, and what each points to. No hints or translations,
// so a worker that validates can import it without the UI along.
import {
	folderPrefix,
	hasScheme,
	isPlainObject,
	resolvedSegments
} from './guards';
import { parseJson } from './json';

/** Keeps the files that parse; one that doesn't leaves its references unresolved. */
export function parsedFiles(
	files: Record<string, string>
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [path, text] of Object.entries(files))
		try {
			out[path] = parseJson(text);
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
		out[path] = t;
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
 * Rewrites a reference in the file at `from` ('' the schema itself) as one the resolver reads anywhere:
 * `file#pointer`, the file by path from the schema's folder. Undefined for a URL or an absolute path.
 */
function canonicalRef(from: string, ref: string): string | undefined {
	const hash = ref.indexOf('#');
	const file = hash < 0 ? ref : ref.slice(0, hash);
	const fragment = hash < 0 ? '' : ref.slice(hash + 1);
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
		return c !== undefined && target(c) !== undefined ? ref : undefined;
	});

/** Copies `doc` with each `$ref` canonical (canonicalRef), so it resolves the same from any file. */
const withCanonicalRefs = (v: unknown, from: string): unknown =>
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

/** Decodes one segment of a JSON pointer in a URI fragment: percent-escapes, then `~1` as `/` and `~0` as `~`. */
export const pointerSegment = (raw: string) =>
	decodeURIComponent(raw).replace(/~1/g, '/').replace(/~0/g, '~');

function pointer(root: unknown, ref: string): unknown {
	if (!ref.startsWith('#')) return undefined;
	let at = root;
	for (const raw of ref.slice(1).split('/').slice(1)) {
		const seg = pointerSegment(raw);
		if (!isPlainObject(at) && !Array.isArray(at)) return undefined;
		at = (at as Record<string, unknown>)[seg];
	}
	return at;
}
