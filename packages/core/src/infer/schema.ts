import { isPlainObject } from './guards';
import type { Hint, Hints } from './hints';
import { parseJson } from './json';
import { columnKey } from './shape';

/** `schemaHints` of a schema file's text; nothing from blank text or a schema that doesn't parse. */
export function schemaHintsOf(text: string | undefined): Hints | undefined {
	if (!text?.trim()) return undefined;
	try {
		return schemaHints(parseJson(text));
	} catch {
		return undefined;
	}
}

/**
 * A JSON Schema read as hints: what it says for sure about each field, laid under the reader's
 * own hints. Titles name fields, descriptions explain them, formats and enums settle what
 * inference guesses, and properties order a table's columns. Only `#/…` references resolve:
 * the page fetches nothing.
 */
export function schemaHints(schema: unknown): Hints {
	const out: Hints = {};
	if (!isPlainObject(schema)) return out;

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
				const target = pointer(schema, $ref);
				if (!isPlainObject(target))
					return Object.keys(rest).length ? rest : undefined;
				s = { ...target, ...rest };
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
	visit(schema, '$', 0, new Set());
	return out;
}

/** What one field's schema says about showing it. */
function fieldHint(s: Record<string, unknown>): Hint {
	const h: Hint = {};
	if (typeof s.title === 'string' && s.title.trim()) h.label = s.title.trim();
	if (typeof s.description === 'string' && s.description.trim())
		h.description = s.description.trim();
	const format = FORMATS[String(s.format)];
	if (format) h.format = format;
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
	url: 'url'
};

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
