import { isPlainObject } from '../guards';
import { own, setOwn } from '../record';
import type { FieldOptions, AuiOptions } from '../aui';
import { parseJson, stringify } from '../json';
import { columnKey, REST } from '../shape';
import { isListOfWords, parsedFiles } from './schema-refs';
import { schemaResolver } from './schema-walk';

/**
 * Picks the schema a document is shown and checked with: the reader's, beside the data or given with it,
 * else the one its format comes with (Parsed.schema).
 */
export const ownSchema = (
	reader: string | undefined,
	format: string | undefined
): string | undefined => (reader?.trim() ? reader : format);

/**
 * Reads a schema file's text with `schemaOptions`; gives nothing from blank text or a schema that doesn't parse.
 * `files`: the texts of the files its `$ref`s point to (schemaFiles), by path from its folder.
 */
export function schemaOptionsOf(
	text: string | undefined,
	files: Record<string, string> = {}
): AuiOptions | undefined {
	if (!text?.trim()) return undefined;
	try {
		return schemaOptions(parseJson(text), parsedFiles(files));
	} catch {
		return undefined;
	}
}

/**
 * Reads a JSON Schema as options: what it says for sure about each field, laid under the reader's
 * own options. Titles name fields, descriptions explain them, formats and enums settle what
 * inference guesses, and properties order a table's columns. References resolve within the
 * schema (`#/$defs/…`) and into `files`, the parsed files beside it by path from its folder
 * (schemaFiles reads them).
 */
export function schemaOptions(
	schema: unknown,
	files: Record<string, unknown> = {}
): AuiOptions {
	const out: AuiOptions = {};
	if (!isPlainObject(schema)) return out;
	const { root, resolve } = schemaResolver(schema, files);

	/** Holds where `add` writes: the result, or one branch's own while it's read. */
	let sink = out;
	const add = (pattern: string, fieldOptions: FieldOptions) => {
		if (Object.keys(fieldOptions).length)
			setOwn(sink, pattern, { ...sink[pattern], ...fieldOptions });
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
		if (pattern !== '$' && own) add(pattern, schemaFieldOptions(s));
		// The forms a value may take: what each says of its fields holds where the value takes it.
		for (const alt of [s.oneOf, s.anyOf])
			if (Array.isArray(alt) && !isListOfWords(alt)) {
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
					columns: [
						...Object.keys(items.properties).filter(plainKey).map(columnKey),
						REST
					]
				});
			visit(s.items, `${pattern}[]`, depth + 1, new Set(seen));
		}
	};
	visit(root, '$', 0, new Set());
	return out;
}

/**
 * Collects what the branches of a `oneOf` say of their fields, where they don't contradict each other: a
 * field one branch titles "Amount" and another "Refunded" gets neither, as options can't follow
 * which branch a value takes.
 */
function agreed(branches: AuiOptions[]): AuiOptions {
	const out: AuiOptions = {};
	const said = new Map<string, Map<string, string>>();
	for (const auiOptions of branches)
		for (const [pattern, fieldOptions] of Object.entries(auiOptions))
			for (const [key, value] of Object.entries(fieldOptions)) {
				const byKey = said.get(pattern) ?? new Map<string, string>();
				said.set(pattern, byKey);
				const json = stringify(value);
				const before = byKey.get(key);
				if (before === undefined) {
					byKey.set(key, json);
					setOwn(out, pattern, { ...out[pattern], [key]: value });
				} else if (before !== json && out[pattern]) {
					const { [key as keyof FieldOptions]: dropped, ...rest } =
						out[pattern];
					void dropped;
					setOwn(out, pattern, rest);
				}
			}
	return out;
}

/** Holds the most allowed words that read as chips. */
const MOST_CHIPS = 20;

/** Reads what one field's schema says about showing it. */
function schemaFieldOptions(s: Record<string, unknown>): FieldOptions {
	const h: FieldOptions = {};
	if (typeof s.title === 'string' && s.title.trim()) h.label = s.title.trim();
	if (typeof s.description === 'string' && s.description.trim())
		h.description = s.description.trim();
	const format =
		own(FORMATS, String(s.format)) ?? mediaFormat(s.contentMediaType);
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
	// A short list of allowed words reads as chips. Names show however long the list is: a longer
	// one as text, which a column's own name (`country`) would otherwise make chips.
	const words = allowedWords(s);
	if (words) {
		const named = Object.keys(words.names).length > 0;
		if (words.count <= MOST_CHIPS) h.format = 'chip';
		else if (named) h.format ??= 'text';
		if (named) h.values = words.names;
	}
	return h;
}

const FORMATS: Record<string, FieldOptions['format']> = {
	'date-time': 'date',
	date: 'date',
	email: 'email',
	'idn-email': 'email',
	uri: 'link',
	iri: 'link',
	url: 'link',
	duration: 'duration'
};

/** Reads what a string's `contentMediaType` says it holds: an image (base64 or a data URI), markdown. */
function mediaFormat(type: unknown): FieldOptions['format'] {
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
 * Finds the words a schema allows, how many and what it names them: an `enum` of strings, named by
 * `x-enumNames`, or a `oneOf` or `anyOf` of `const`s, each named by its `title`.
 */
function allowedWords(
	s: Record<string, unknown>
): { count: number; names: Record<string, string> } | undefined {
	const alt = s.oneOf ?? s.anyOf;
	if (Array.isArray(alt) && isListOfWords(alt))
		return {
			count: alt.length,
			names: Object.fromEntries(
				(alt as { const: string; title?: unknown }[]).flatMap((a) =>
					typeof a.title === 'string' ? [[a.const, a.title]] : []
				)
			)
		};
	const list = s.enum;
	if (
		!Array.isArray(list)
		|| !list.length
		|| !list.every((v) => typeof v === 'string')
	)
		return undefined;
	const names = s['x-enumNames'];
	return {
		count: list.length,
		names:
			Array.isArray(names) && names.length === list.length
				? Object.fromEntries(list.map((v, i) => [v, String(names[i])]))
				: {}
	};
}

/** Tells whether a key can be named by an option pattern, which splits on dots and brackets. */
const plainKey = (k: string) => !/[.[\]*$]/.test(k) && k !== '';
