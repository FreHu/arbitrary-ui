import { isPlainObject } from './guards';
import type { Hint, Hints } from './hints';
import { parseJson } from './json';
import { columnKey } from './shape';

/**
 * `schemaHints` of a schema file's text; nothing from blank text or a schema that doesn't parse.
 * `files`: the texts of the files its `$ref`s point to (schemaFiles), by path from its folder.
 */
export function schemaHintsOf(
	text: string | undefined,
	files: Record<string, string> = {}
): Hints | undefined {
	if (!text?.trim()) return undefined;
	try {
		return schemaHints(parseJson(text), parsedFiles(files));
	} catch {
		return undefined;
	}
}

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

/**
 * A JSON Schema read as hints: what it says for sure about each field, laid under the reader's
 * own hints. Titles name fields, descriptions explain them, formats and enums settle what
 * inference guesses, and properties order a table's columns. References resolve within the
 * schema (`#/$defs/…`) and into `files`, the parsed files beside it by path from its folder
 * (schemaFiles reads them): the page fetches nothing.
 */
export function schemaHints(
	schema: unknown,
	files: Record<string, unknown> = {}
): Hints {
	const out: Hints = {};
	if (!isPlainObject(schema)) return out;
	const { root, target } = schemaDocs(schema, files);

	const resolve = (
		s: unknown,
		seen: Set<string>
	): Record<string, unknown> | undefined => {
		for (let i = 0; i < 32 && isPlainObject(s); i++) {
			if (typeof s.$ref === 'string') {
				// A recursive schema (a tree's children are trees) stops where it repeats.
				if (seen.has(s.$ref)) return undefined;
				seen.add(s.$ref);
				const { $ref, ...rest } = s;
				const to = target($ref);
				if (!isPlainObject(to))
					return Object.keys(rest).length ? rest : undefined;
				s = { ...to, ...rest };
				continue;
			}
			// `anyOf: [X, { type: "null" }]` is X that may be missing.
			const alt = s.anyOf ?? s.oneOf;
			if (Array.isArray(alt) && !isEnumLike(alt)) {
				const real = alt.filter(
					(a) => !(isPlainObject(a) && a.type === 'null')
				);
				if (real.length === 1) {
					const { anyOf, oneOf, ...rest } = s;
					void anyOf;
					void oneOf;
					s = { ...(real[0] as object), ...rest };
					continue;
				}
			}
			if (Array.isArray(s.allOf)) {
				const { allOf, ...rest } = s;
				s = Object.assign(
					{},
					...(allOf as unknown[]).map((a) => resolve(a, new Set(seen)) ?? {}),
					rest
				);
				continue;
			}
			return s;
		}
		return undefined;
	};

	const add = (pattern: string, hint: Hint) => {
		if (Object.keys(hint).length) out[pattern] = { ...out[pattern], ...hint };
	};

	const visit = (
		raw: unknown,
		pattern: string,
		depth: number,
		seen: Set<string>
	) => {
		if (depth > 12) return;
		const s = resolve(raw, seen);
		if (!s) return;
		if (pattern !== '$') add(pattern, fieldHint(s));
		const props = isPlainObject(s.properties) ? s.properties : undefined;
		if (props)
			for (const [k, sub] of Object.entries(props))
				if (plainKey(k))
					visit(sub, `${pattern}.${k}`, depth + 1, new Set(seen));
		if (s.items !== undefined) {
			const items = resolve(s.items, new Set(seen));
			// A table's columns follow the schema's property order; fields it doesn't list follow.
			if (items && isPlainObject(items.properties))
				add(pattern, {
					order: Object.keys(items.properties).filter(plainKey).map(columnKey)
				});
			visit(s.items, `${pattern}[]`, depth + 1, new Set(seen));
		}
	};
	visit(root, '$', 0, new Set());
	return out;
}

/** What one field's schema says about showing it. */
function fieldHint(s: Record<string, unknown>): Hint {
	const h: Hint = {};
	if (typeof s.title === 'string' && s.title.trim()) h.label = s.title.trim();
	if (typeof s.description === 'string' && s.description.trim())
		h.description = s.description.trim();
	const format = FORMATS[String(s.format)] ?? mediaFormat(s.contentMediaType);
	if (format) h.format = format;
	const decimals = decimalsOf(s);
	if (decimals !== undefined) h.decimals = decimals;
	// Both ends, or nothing: `minimum: 0` alone says a value can't be negative, not where a scale ends.
	const bound = (...ends: unknown[]) =>
		ends.find((e): e is number => typeof e === 'number' && Number.isFinite(e));
	const low = bound(s.minimum, s.exclusiveMinimum);
	const high = bound(s.maximum, s.exclusiveMaximum);
	if (low !== undefined && high !== undefined && low < high)
		h.range = [low, high];
	// A short list of allowed words reads as chips; named ones show their names.
	const names = enumNames(s);
	if (names) {
		h.format = 'chip';
		if (Object.keys(names).length) h.values = names;
	}
	return h;
}

const FORMATS: Record<string, Hint['format']> = {
	'date-time': 'date',
	date: 'date',
	email: 'email',
	'idn-email': 'email',
	uri: 'url',
	iri: 'url',
	url: 'url',
	duration: 'duration'
};

/** What a string's `contentMediaType` says it holds: an image (base64 or a data URI), markdown. */
function mediaFormat(type: unknown): Hint['format'] {
	if (typeof type !== 'string') return undefined;
	const t = type.toLowerCase().split(';')[0].trim();
	if (t.startsWith('image/')) return 'image';
	if (t === 'text/markdown') return 'markdown';
	return undefined;
}

/**
 * Fraction digits a number's schema fixes: none for an integer, as many as `multipleOf` has
 * (0.01 → 2, 0.25 → 2, 5 → 0). Undefined when it fixes none.
 */
function decimalsOf(s: Record<string, unknown>): number | undefined {
	const m = s.multipleOf;
	if (typeof m === 'number' && Number.isFinite(m) && m > 0) {
		const [, fraction = ''] = String(m).split('.');
		// 1e-7 and smaller write as exponents: no step that fine is about display.
		return /e/i.test(String(m)) ? undefined : fraction.length;
	}
	return s.type === 'integer' ? 0 : undefined;
}

/**
 * The value → name map of an enum, empty when its values have no names, undefined when it isn't
 * a short enum of words. Names come from `oneOf: [{ const, title }]` or `x-enumNames`.
 */
function enumNames(
	s: Record<string, unknown>
): Record<string, string> | undefined {
	const alt = s.oneOf ?? s.anyOf;
	if (Array.isArray(alt) && isEnumLike(alt))
		return Object.fromEntries(
			(alt as { const: unknown; title?: string }[])
				.filter((a) => typeof a.title === 'string')
				.map((a) => [String(a.const), a.title!])
		);
	if (
		!Array.isArray(s.enum)
		|| !s.enum.length
		|| s.enum.length > 20
		|| !s.enum.every((v) => typeof v === 'string')
	)
		return undefined;
	const names = s['x-enumNames'];
	return Array.isArray(names) && names.length === s.enum.length
		? Object.fromEntries(s.enum.map((v, i) => [v, String(names[i])]))
		: {};
}

const isEnumLike = (alt: unknown[]) =>
	alt.length > 0
	&& alt.length <= 20
	&& alt.every(
		(a) => isPlainObject(a) && 'const' in a && typeof a.const === 'string'
	);

/** A key a hint pattern can name: patterns split on dots and brackets. */
const plainKey = (k: string) => !/[.[\]*$]/.test(k) && k !== '';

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
