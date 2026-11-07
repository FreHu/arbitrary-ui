// A schema's `$ref`s: the files they reach, and what each points to. No hints or translations,
// so a worker that validates can import it without the UI along.
import { isPlainObject } from './guards';
import { parseJson } from './json';

/** The files that parse; one that doesn't leaves its references unresolved. */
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

/** At most this many files a schema's references reach, counting through each other. */
const MAX_FILES = 32;

/**
 * The texts of the files a schema's `$ref`s reach (`defs.json#/$defs/money`), and theirs in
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
 * A path schemaFiles asks for, from the folder of the schema at `schemaPath` (`schemas/orders.json`)
 * to one from the folder that holds it: `defs.json` → `schemas/defs.json`.
 */
export const besideSchema = (schemaPath: string, path: string) =>
	normalize(
		`${schemaPath.includes('/') ? schemaPath.slice(0, schemaPath.lastIndexOf('/') + 1) : ''}${path}`
	);

/** `a/b/../c.json` → `a/c.json`; `..` past the start stays, for the host to refuse or allow. */
function normalize(path: string): string {
	const out: string[] = [];
	for (const seg of path.split('/')) {
		if (seg === '' || seg === '.') continue;
		if (seg === '..' && out.length && out.at(-1) !== '..') out.pop();
		else out.push(seg);
	}
	return out.join('/');
}

/**
 * A reference in the file at `from` ('' the schema itself) as one the resolver reads anywhere:
 * `file#pointer`, the file by path from the schema's folder. Undefined for a URL or an absolute path.
 */
function canonicalRef(from: string, ref: string): string | undefined {
	const hash = ref.indexOf('#');
	const file = hash < 0 ? ref : ref.slice(0, hash);
	const fragment = hash < 0 ? '' : ref.slice(hash + 1);
	if (!file) return `${from}#${fragment}`;
	if (/^[a-z][a-z0-9+.-]*:|^[/\\]|\\/i.test(file)) return undefined;
	const dir = from.includes('/')
		? from.slice(0, from.lastIndexOf('/') + 1)
		: '';
	try {
		return `${normalize(decodeURI(dir + file))}#${fragment}`;
	} catch {
		return undefined;
	}
}

/** The other files the `$ref`s in `doc` (the file at `from`) point to. */
function fileRefs(doc: unknown, from: string): string[] {
	const out = new Set<string>();
	walkRefs(doc, (ref) => {
		const c = canonicalRef(from, ref);
		const file = c?.slice(0, c.indexOf('#'));
		if (file && file !== from) out.add(file);
	});
	return [...out];
}

function walkRefs(v: unknown, each: (ref: string) => void, depth = 0) {
	if (depth > 64) return;
	if (Array.isArray(v)) for (const x of v) walkRefs(x, each, depth + 1);
	else if (isPlainObject(v))
		for (const [k, x] of Object.entries(v))
			if (k === '$ref' && typeof x === 'string') each(x);
			else walkRefs(x, each, depth + 1);
}

/**
 * `doc` (the file at `from`) without the `$ref`s that reach nothing: a missing file, a URL, a
 * pointer to nowhere. A validator then checks nothing there, rather than failing on them.
 */
export function withoutDeadRefs(
	v: unknown,
	from: string,
	target: (ref: string) => unknown,
	depth = 0
): unknown {
	if (depth > 64) return v;
	if (Array.isArray(v))
		return v.map((x) => withoutDeadRefs(x, from, target, depth + 1));
	if (!isPlainObject(v)) return v;
	return Object.fromEntries(
		Object.entries(v).flatMap(([k, x]) => {
			if (k !== '$ref' || typeof x !== 'string')
				return [[k, withoutDeadRefs(x, from, target, depth + 1)]];
			const c = canonicalRef(from, x);
			return c !== undefined && target(c) !== undefined ? [[k, x]] : [];
		})
	);
}

/** `doc` with each `$ref` canonical (canonicalRef), so it resolves the same from any file. */
function withCanonicalRefs(v: unknown, from: string, depth = 0): unknown {
	if (depth > 64) return v;
	if (Array.isArray(v))
		return v.map((x) => withCanonicalRefs(x, from, depth + 1));
	if (!isPlainObject(v)) return v;
	return Object.fromEntries(
		Object.entries(v).map(([k, x]) => [
			k,
			k === '$ref' && typeof x === 'string'
				? (canonicalRef(from, x) ?? x)
				: withCanonicalRefs(x, from, depth + 1)
		])
	);
}

/**
 * A schema and the files beside it with every `$ref` canonical, and what a canonical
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
	if (!ref.startsWith('#')) return undefined;
	let at = root;
	for (const raw of ref.slice(1).split('/').slice(1)) {
		const seg = decodeURIComponent(raw).replace(/~1/g, '/').replace(/~0/g, '~');
		if (!isPlainObject(at) && !Array.isArray(at)) return undefined;
		at = (at as Record<string, unknown>)[seg];
	}
	return at;
}
