// Walks a JSON Schema the way the data is walked: follows its `$ref`s (within it and into the files beside
// it), lays `allOf` together and reads `anyOf: [X, null]` as X. schemaOptions reads a schema as options
// through it; schemaAt finds what the schema says at a place in the data, for the structure view.
import { EACH, type Path } from '../aui';
import { isPlainObject } from '../guards';
import { schemaDocs } from './schema-refs';
import { assignOwn } from '../record';

type Node = Record<string, unknown>;

/** A short list of named words reads as chips (schema.ts), not as forms to tell apart. */
export const isEnumLike = (alt: unknown[]) =>
	alt.length > 0
	&& alt.length <= 20
	&& alt.every(
		(a) => isPlainObject(a) && 'const' in a && typeof a.const === 'string'
	);

/**
 * Gives a schema's root, its `$ref`s canonical, and `resolve`, which turns a node into what it says
 * in full: its `$ref` followed, `allOf` laid together, `anyOf: [X, { type: "null" }]` read as X.
 * Undefined for what isn't a schema, or a reference that repeats one in `seen` (a tree's children
 * are trees).
 */
export function schemaResolver(
	schema: unknown,
	files: Record<string, unknown> = {}
): {
	root: unknown;
	resolve: (s: unknown, seen: Set<string>) => Node | undefined;
} {
	const { root, target } = schemaDocs(schema, files);
	const resolve = (s: unknown, seen: Set<string>): Node | undefined => {
		for (let i = 0; i < 32 && isPlainObject(s); i++) {
			if (typeof s.$ref === 'string') {
				if (seen.has(s.$ref)) return undefined;
				seen.add(s.$ref);
				const { $ref, ...rest } = s;
				const to = target($ref);
				if (!isPlainObject(to))
					return Object.keys(rest).length ? rest : undefined;
				s = { ...to, ...rest };
				continue;
			}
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
				s = assignOwn(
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
	return { root, resolve };
}

/** Describes what a schema says at one place in the data: the node itself, and the forms its `oneOf` or `anyOf` offers. */
export interface SchemaPlace {
	node: Node;
	/** Holds each form a value there may take, resolved, where the schema offers more than one. */
	forms: Node[];
}

/**
 * Finds what `schema` says at each place a pattern names (`['orders', EACH, 'status']`, as the structure
 * view's rows give them): a field under `properties`, else a matching `patternProperties`, else
 * `additionalProperties`; EACH under `items`, or a map's `additionalProperties`. A place inside a
 * `oneOf` is looked for in each form. Undefined where the schema says nothing there.
 */
export function schemaAt(
	schema: unknown,
	files: Record<string, unknown> = {}
): (pattern: Path) => SchemaPlace | undefined {
	const { root, resolve } = schemaResolver(schema, files);
	const placeOf = (raw: unknown): SchemaPlace | undefined => {
		const node = resolve(raw, new Set());
		if (!node) return undefined;
		const alt = node.oneOf ?? node.anyOf;
		const forms =
			Array.isArray(alt) && !isEnumLike(alt)
				? alt.flatMap((a) => {
						const r = resolve(a, new Set());
						return r && r.type !== 'null' ? [r] : [];
					})
				: [];
		return { node, forms };
	};
	const inside = (n: Node, segment: Path[number]): unknown => {
		if (segment === EACH) {
			if (isPlainObject(n.items)) return n.items;
			if (isPlainObject(n.additionalProperties)) return n.additionalProperties;
			return isPlainObject(n.patternProperties)
				? Object.values(n.patternProperties)[0]
				: undefined;
		}
		const key = String(segment);
		if (isPlainObject(n.properties) && Object.hasOwn(n.properties, key))
			return n.properties[key];
		if (isPlainObject(n.patternProperties))
			for (const [p, s] of Object.entries(n.patternProperties))
				if (matches(p, key)) return s;
		return isPlainObject(n.additionalProperties)
			? n.additionalProperties
			: undefined;
	};
	return (pattern) => {
		let place = placeOf(root);
		for (const segment of pattern) {
			if (!place) return undefined;
			// A field several forms name is any one of what they say: `method` is "card" in one
			// form, "transfer" in another.
			const found = [place.node, ...place.forms].flatMap((n) => {
				const next = inside(n, segment);
				return next === undefined ? [] : [next];
			});
			if (found.length === 0) place = undefined;
			else place = placeOf(found.length === 1 ? found[0] : { anyOf: found });
		}
		return place;
	};
}

/** Tests a `patternProperties` pattern; one that isn't a regular expression here matches nothing. */
function matches(pattern: string, key: string): boolean {
	try {
		return new RegExp(pattern, 'u').test(key);
	} catch {
		return false;
	}
}

/** Lists the fields a place names, in the schema's order: its own `properties`, then its forms'. */
export function declaredFields(p: SchemaPlace): string[] {
	const keys = new Set<string>();
	for (const n of [p.node, ...p.forms])
		if (isPlainObject(n.properties))
			for (const k of Object.keys(n.properties)) keys.add(k);
	return [...keys];
}

/** Tells whether a place names its fields at all, so a field it doesn't name stands out. */
export const namesFields = (p: SchemaPlace) =>
	[p.node, ...p.forms].some((n) => isPlainObject(n.properties));

/** Tells whether a place takes fields past those it names: a pattern of names, or any other. */
export const takesOthers = (p: SchemaPlace) =>
	[p.node, ...p.forms].some(
		(n) =>
			isPlainObject(n.patternProperties)
			|| isPlainObject(n.additionalProperties)
			|| n.additionalProperties === true
	);

/** Lists the fields every object there must have: the place's own `required`, not one form's. */
export const requiredFields = (p: SchemaPlace): string[] =>
	Array.isArray(p.node.required)
		? p.node.required.filter((k): k is string => typeof k === 'string')
		: [];

/**
 * Lists the values a place allows, where it lists them: an `enum`, a `const`, a `oneOf` of named
 * `const`s, or forms that each list theirs. Undefined where any form leaves its values open.
 */
export function allowedValues(p: SchemaPlace): unknown[] | undefined {
	const own = listedValues(p.node);
	if (own || !p.forms.length) return own;
	const each = p.forms.map(listedValues);
	if (each.some((v) => v === undefined)) return undefined;
	return [...new Set(each.flat())];
}

function listedValues(n: Node): unknown[] | undefined {
	if (Array.isArray(n.enum)) return n.enum.filter((v) => v !== null);
	if ('const' in n) return [n.const];
	const alt = n.oneOf ?? n.anyOf;
	if (Array.isArray(alt) && isEnumLike(alt))
		return alt.map((a) => (a as Node).const);
	return undefined;
}

/** Gives the range a place allows a number, either end open where the schema leaves it so. */
export function allowedRange(
	p: SchemaPlace
): { min?: number; max?: number } | undefined {
	const n = p.node;
	const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
	const min = num(n.minimum) ?? num(n.exclusiveMinimum);
	const max = num(n.maximum) ?? num(n.exclusiveMaximum);
	return min === undefined && max === undefined ? undefined : { min, max };
}
