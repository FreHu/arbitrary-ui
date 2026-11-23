import { isPlainObject } from './guards';
import { setOwn } from './record';
import type { Hint, Hints } from './hints';
import { parseJson, stringify } from './json';
import { columnKey } from './shape';
import { parsedFiles, schemaDocs } from './schema-refs';

/**
 * Reads a schema file's text with `schemaHints`; gives nothing from blank text or a schema that doesn't parse.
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

/**
 * Reads a JSON Schema as hints: what it says for sure about each field, laid under the reader's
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

	/** Holds where `add` writes: the result, or one branch's own while it's read. */
	let sink = out;
	const add = (pattern: string, hint: Hint) => {
		if (Object.keys(hint).length) sink[pattern] = { ...sink[pattern], ...hint };
	};

	/** `own` says whether what the node says names the value at `pattern`; a branch's title names the branch, not it. */
	const visit = (
		raw: unknown,
		pattern: string,
		depth: number,
		seen: Set<string>,
		own = true
	) => {
		if (depth > 12) return;
		const s = resolve(raw, seen);
		if (!s) return;
		if (pattern !== '$' && own) add(pattern, fieldHint(s));
		// The forms a value may take: what each says of its fields holds where the value takes it.
		for (const alt of [s.oneOf, s.anyOf])
			if (Array.isArray(alt) && !isEnumLike(alt)) {
				const outer = sink;
				const each = alt.map((branch) => {
					sink = {};
					visit(branch, pattern, depth + 1, new Set(seen), false);
					return sink;
				});
				sink = outer;
				for (const [p, h] of Object.entries(agreed(each))) add(p, h);
			}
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

/**
 * Collects what the branches of a `oneOf` say of their fields, where they don't contradict each other: a
 * field one branch titles "Amount" and another "Refunded" gets neither, as hints can't follow
 * which branch a value takes.
 */
function agreed(branches: Hints[]): Hints {
	const out: Hints = {};
	const said = new Map<string, Map<string, string>>();
	for (const hints of branches)
		for (const [pattern, hint] of Object.entries(hints))
			for (const [key, value] of Object.entries(hint)) {
				const byKey = said.get(pattern) ?? new Map<string, string>();
				said.set(pattern, byKey);
				const json = stringify(value);
				const before = byKey.get(key);
				if (before === undefined) {
					byKey.set(key, json);
					setOwn(out, pattern, { ...out[pattern], [key]: value });
				} else if (before !== json && out[pattern]) {
					const { [key as keyof Hint]: dropped, ...rest } = out[pattern];
					void dropped;
					setOwn(out, pattern, rest);
				}
			}
	return out;
}

/** Reads what one field's schema says about showing it. */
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

/** Reads what a string's `contentMediaType` says it holds: an image (base64 or a data URI), markdown. */
function mediaFormat(type: unknown): Hint['format'] {
	if (typeof type !== 'string') return undefined;
	const t = type.toLowerCase().split(';')[0].trim();
	if (t.startsWith('image/')) return 'image';
	if (t === 'text/markdown') return 'markdown';
	return undefined;
}

/**
 * Finds the fraction digits a number's schema fixes: none for an integer, as many as `multipleOf` has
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
 * Builds the value → name map of an enum, empty when its values have no names, undefined when it isn't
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

/** Tells whether a key can be named by a hint pattern, which splits on dots and brackets. */
const plainKey = (k: string) => !/[.[\]*$]/.test(k) && k !== '';
