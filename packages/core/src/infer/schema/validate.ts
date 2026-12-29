// Finds where data breaks its JSON Schema: each value that fails, by path, with what the schema says
// there. @cfworker/json-schema does the validating; it interprets the schema rather than
// compiling it to code, which the pages' CSP (no eval) needs.
import { textsAsWritten } from '../texts-as-written';
import {
	dereference,
	validate as check,
	type OutputUnit,
	type Schema,
	type SchemaDraft,
	type ValidationResult
} from '@cfworker/json-schema';
import {
	isPlainObject,
	messageOf,
	pointerOf,
	pointerSegments,
	valueAt
} from '../guards';
import { stringify } from '../json';
import { own, setOwn } from '../record';
import type { Path } from '../aui';
import {
	BY_NAME,
	schemaDocs,
	webAddress,
	withoutDeadRefs
} from './schema-refs';

export interface SchemaError {
	/** Locates the value that fails; for a missing required field, where it would be. */
	path: Path;
	/**
	 * Names the keyword it fails: `type`, `minimum`, `required` (also for a field another one asks for);
	 * `propertyNames` for a field whose name isn't allowed, `false` for one the schema has no room for.
	 */
	keyword: string;
	/** Gives what the keyword says there: the type, the limit, the allowed values, the pattern. */
	expected?: unknown;
	/** Names the value's own type, for a `type` error. */
	actual?: string;
}

export interface Validation {
	/** Lists the first `max` errors, in document order. */
	errors: SchemaError[];
	/** Counts every error, past `max`. */
	total: number;
	/** Counts the values that fail, past `max` too: one that breaks two rules once, each missing field by itself. */
	values: number;
	/** Says why the data couldn't be checked: then no errors says nothing about it. */
	unchecked?: string;
}

/** Holds where the schema and its files are registered, so `$ref`s resolve by their paths from its folder. */
const BASE = 'https://schema.invalid/';
const ROOT = `${BASE}__schema__.json`;

/** Lists keywords whose error only says something below them failed: the error below is the one to show. */
const WRAPPERS = new Set([
	'items',
	'prefixItems',
	'additionalItems',
	'properties',
	'patternProperties',
	'additionalProperties',
	'unevaluatedProperties',
	'unevaluatedItems',
	'dependentSchemas',
	'dependencies',
	'$ref',
	'$recursiveRef',
	'$dynamicRef',
	'allOf',
	'if',
	'then',
	'else'
]);

/**
 * Lists keywords that try subschemas: the tries' errors are theirs, not the value's, and the keyword has one of
 * its own. An `if` tells of none of its tries.
 */
const TRIES = new Set(['anyOf', 'oneOf', 'not', 'contains', 'propertyNames']);

/** Lists keywords that hold a list of schemas, `items` in the drafts before 2020-12. */
const LISTED = new Set(['allOf', 'anyOf', 'oneOf', 'prefixItems', 'items']);

/** Matches an exclusive bound written as a flag beside the bound, as draft 4 and OpenAPI 3.0 do. */
const FLAGGED_BOUND = /"exclusiveM(?:in|ax)imum":(?:true|false)/;

/** Finds the draft the schema names in `$schema`; where it names none, 2020-12, or 4 by how it writes a bound. */
function draftOf(schema: unknown): SchemaDraft {
	const s =
		isPlainObject(schema) && typeof schema.$schema === 'string'
			? schema.$schema
			: '';
	if (/draft-0?4/.test(s)) return '4';
	if (/draft-0?[67]/.test(s)) return '7';
	if (s.includes('2019-09')) return '2019-09';
	if (!s && FLAGGED_BOUND.test(stringify(schema))) return '4';
	return '2020-12';
}

/** Turns a keyword location (`#/rows/0/a~1b`) into a path (`['rows', 0, 'a/b']`), with numbers where the value holds a list. */
function pathOf(location: string, value: unknown): Path {
	const out: (string | number)[] = [];
	let at = value;
	for (const seg of pointerSegments(location) ?? []) {
		const key = Array.isArray(at) && /^\d+$/.test(seg) ? Number(seg) : seg;
		out.push(key);
		at = valueAt(at, [key]);
	}
	return out;
}

/** Gives JSON's name for a value's type, as `type` keywords name them. */
function typeName(v: unknown): string {
	if (v === null) return 'null';
	if (Array.isArray(v)) return 'array';
	if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
	if (typeof v === 'bigint') return 'integer';
	return typeof v;
}

/** Describes where in the schema an error is from. */
interface Origin {
	/** Holds the schema whose keyword fails; undefined where a dynamic reference leaves open which it is. */
	node: Record<string, unknown> | undefined;
	/** Says the keyword is inside something only tried (TRIES). */
	tried: boolean;
	/** Holds the location of the schema that calls a value unknown (`unevaluatedProperties`), where this is that error. */
	unknownTo: string | undefined;
}

/**
 * Reads a keyword's location from the root, telling keywords from names on the way (a field may be called
 * `not`) and following each reference it passes through.
 */
function originOf(unit: OutputUnit, { root, docs, target }: Checker): Origin {
	const segments = pointerSegments(unit.keywordLocation) ?? [];
	// A `false` has no keyword: its location is the schema's own.
	if (unit.keyword !== 'false') segments.pop();
	let at: unknown = root;
	let tried = false;
	for (let i = 0; i < segments.length; i++) {
		const keyword = segments[i];
		const node = isPlainObject(at) ? at : {};
		if (keyword === '$ref') {
			at = typeof node.$ref === 'string' ? target(node.$ref) : undefined;
			continue;
		}
		if (keyword === '$dynamicRef' || keyword === '$recursiveRef') {
			at = dynamicTarget(node[keyword], docs);
			continue;
		}
		tried ||= TRIES.has(keyword);
		at = own(node, keyword);
		const next = segments[i + 1];
		if (
			next !== undefined
			&& (BY_NAME.has(keyword) || (LISTED.has(keyword) && /^\d+$/.test(next)))
		) {
			at = own((at ?? {}) as Record<string, unknown>, next);
			i++;
		}
	}
	const unevaluated = UNEVALUATED.exec(unit.keywordLocation)?.[0];
	return {
		node: isPlainObject(at) ? at : undefined,
		tried,
		unknownTo: unevaluated && unit.keywordLocation.slice(0, -unevaluated.length)
	};
}

/** Finds the one schema a dynamic reference can mean; undefined where there are several, as which depends on the way there. */
function dynamicTarget(
	ref: unknown,
	docs: ReadonlyMap<string, unknown>
): unknown {
	const name = typeof ref === 'string' ? ref.split('#')[1] : undefined;
	if (name === undefined) return undefined;
	const found = new Set<unknown>();
	const walk = (v: unknown, depth: number) => {
		if (typeof v !== 'object' || v === null || depth > 64) return;
		if (own(v as Record<string, unknown>, '$dynamicAnchor') === name)
			found.add(v);
		for (const x of Object.values(v)) walk(x, depth + 1);
	};
	const files = new Set(docs.values());
	// `$recursiveRef: "#"`: the whole schema.
	if (!name) return docs.size === 1 ? docs.get('') : undefined;
	for (const doc of files) walk(doc, 0);
	return found.size === 1 ? [...found][0] : undefined;
}

export interface Checker {
	/** Holds the schema as registered: each `$ref` knows its target in `lookup`. */
	schema: Schema | boolean;
	/** Holds every registered schema node, by its absolute URI. */
	lookup: Record<string, Schema | boolean>;
	/** Holds the schema and what its canonical references point to (schemaDocs). */
	root: unknown;
	docs: ReadonlyMap<string, unknown>;
	target: (ref: string) => unknown;
	/** Checks `value` against `under`, a node of `schema`; `shortCircuit` stops at the first error, for a yes or no. */
	check(
		value: unknown,
		under?: Schema | boolean,
		shortCircuit?: boolean
	): ValidationResult;
}

/**
 * Builds a checker for `schema`, with the files its `$ref`s reach registered by their paths from its
 * folder; a reference that reaches nothing is dropped, so it fails nothing. Undefined for what
 * isn't a schema.
 */
export function validatorFor(
	schema: unknown,
	files: Record<string, unknown> = {}
): Checker | undefined {
	try {
		return checkerFor(schema, files);
	} catch {
		return undefined;
	}
}

/**
 * Copies `v` with each bigint as the nearest number, for the validator, which refuses a bigint outright:
 * a type, a bound or an enum checks the same either way, and the copy has the document's shape, so an
 * error's path points into the document. Returns `v` itself where it holds none.
 */
function asNumbers(v: unknown): unknown {
	if (typeof v === 'bigint') return Number(v);
	if (Array.isArray(v)) {
		let copy: unknown[] | undefined;
		for (let i = 0; i < v.length; i++) {
			const n = asNumbers(v[i]);
			if (n !== v[i]) (copy ??= [...v])[i] = n;
		}
		return copy ?? v;
	}
	if (!isPlainObject(v)) return v;
	let copy: Record<string, unknown> | undefined;
	for (const [k, x] of Object.entries(v)) {
		const n = asNumbers(x);
		if (n !== x) setOwn((copy ??= { ...v }), k, n);
	}
	return copy ?? v;
}

/** Tells whether the validator refused a value for holding a bigint. */
const refusedBigInt = (e: unknown) =>
	e instanceof Error && e.message.includes('"bigint"');

/** Runs validatorFor, throwing why there's nothing to check against. */
function checkerFor(given: unknown, files: Record<string, unknown>): Checker {
	// A schema is read as the data is: an enum or a bound past 2^53 arrives as a bigint.
	const schema = asNumbers(given);
	if (!isPlainObject(schema) && typeof schema !== 'boolean')
		throw new Error('It is not a JSON Schema: an object or true/false.');
	const { root, docs, target } = schemaDocs(
		schema,
		Object.fromEntries(
			Object.entries(files).map(([path, doc]) => [path, asNumbers(doc)])
		)
	);
	const itself = isPlainObject(schema)
		? webAddress(String(schema.$id ?? schema.id))
		: undefined;
	/** Writes a canonical reference as the address its file is registered at. */
	const registered = (ref: string) => {
		const hash = ref.indexOf('#');
		const file = ref.slice(0, hash);
		const at = !file || file === itself ? ROOT : new URL(file, BASE).href;
		return hash === ref.length - 1 ? at : at + ref.slice(hash);
	};
	const live = (doc: unknown, id: string) =>
		isPlainObject(doc)
			? ({
					...(withoutDeadRefs(doc, target, registered) as object),
					$id: id
				} as Schema)
			: (doc as boolean);
	const draft = draftOf(schema);
	// Throws on two files claiming one URI.
	const top = live(root, ROOT);
	const lookup = dereference(top);
	for (const path of Object.keys(files)) {
		const doc = docs.get(path);
		if (isPlainObject(doc))
			dereference(live(doc, new URL(path, BASE).href), lookup);
	}
	return {
		schema: top,
		lookup,
		root,
		docs,
		target,
		// A document with no bigint is checked as it is; one with them, as a copy with numbers.
		check: (value, under = top, shortCircuit = false) => {
			try {
				return check(value, under, draft, lookup, shortCircuit);
			} catch (e) {
				if (!refusedBigInt(e)) throw e;
				return check(asNumbers(value), under, draft, lookup, shortCircuit);
			}
		}
	};
}

/**
 * Finds where `value` breaks `schema`. `files`: the parsed files its `$ref`s reach, by path from its
 * folder (schemaFiles reads them). A reference that reaches nothing fails nothing.
 */
export function validate(
	value: unknown,
	schema: unknown,
	files: Record<string, unknown> = {},
	max = 10_000
): Validation {
	let checker: Checker;
	let units: OutputUnit[];
	try {
		checker = checkerFor(schema, files);
		units = checker.check(textsAsWritten(value)).errors;
	} catch (e) {
		return {
			errors: [],
			total: 0,
			values: 0,
			unchecked: messageOf(e)
		};
	}
	const errors: SchemaError[] = [];
	let total = 0;
	/** Holds where each failing value is, as the checker writes a place. */
	const places = new Set<string>();
	/** Holds the missing fields told of: `required` and another field may both ask for one. */
	const missing = new Set<string>();
	/** Counts how many of an object's missing fields a keyword has told of. */
	const missingSeen = new Map<string, number>();
	/** Holds each keyword's origin, an array's items sharing theirs, and those of each `false`, which has its schema's location. */
	const origins = new Map<string, Origin>();
	const falses = new Map<string, Origin>();
	const add = (at: string, error: () => SchemaError) => {
		total++;
		places.add(at);
		if (errors.length < max) errors.push(error());
	};
	/** Holds the last error told of, for what it makes of a field that counts as unknown only since. */
	let last: OutputUnit | undefined;
	for (const [i, u] of units.entries()) {
		const at = u.instanceLocation;
		const key = u.keywordLocation;
		const known = u.keyword === 'false' ? falses : origins;
		let origin = known.get(key);
		if (!origin) known.set(key, (origin = originOf(u, checker)));
		if (origin.tried) continue;
		if (u.keyword !== 'dependencies' && WRAPPERS.has(u.keyword)) continue;
		const { node } = origin;
		const asks = ASKS_FOR[u.keyword]?.(u, node);
		if (asks) {
			// One error per missing field, in the order the schema lists them: each goes where its field would be.
			const path = pathOf(at, value);
			const instance = valueAt(value, path);
			const left = asks(isPlainObject(instance) ? instance : {});
			const n = missingSeen.get(`${at} ${key}`) ?? 0;
			missingSeen.set(`${at} ${key}`, n + 1);
			const field = left[n];
			const place = field === undefined ? at : at + pointerOf([field]);
			if (missing.has(place)) continue;
			missing.add(place);
			last = u;
			add(place, () => ({
				path: field === undefined ? path : [...path, field],
				keyword: 'required'
			}));
			continue;
		}
		if (WRAPPERS.has(u.keyword)) continue;
		if (u.keyword === 'propertyNames') {
			last = u;
			// The name's own errors follow, at the field.
			const field = units[i + 1].instanceLocation;
			add(field, () => ({
				path: pathOf(field, value),
				keyword: 'propertyNames',
				expected: node?.propertyNames
			}));
			continue;
		}
		if (origin.unknownTo === undefined) last = u;
		else if (last && unknownOnlySince(last, u, origin.unknownTo)) continue;
		add(at, () => {
			const path = pathOf(at, value);
			const e: SchemaError = { path, keyword: u.keyword };
			if (node && u.keyword in node) e.expected = node[u.keyword];
			// Draft 4 writes an exclusive bound as a flag beside it: the error is the exclusive one.
			const flag = { minimum: 'exclusiveMinimum', maximum: 'exclusiveMaximum' }[
				u.keyword
			];
			if (flag && node?.[flag] === true) e.keyword = flag;
			if (u.keyword === 'type') e.actual = typeName(valueAt(value, path));
			return e;
		});
	}
	return { errors, total, values: places.size };
}

type Fields = Record<string, unknown>;

const missingOf = (names: unknown, fields: Fields): string[] =>
	(Array.isArray(names) ? names : []).filter(
		(k): k is string => typeof k === 'string' && !Object.hasOwn(fields, k)
	);

/** Lists what the fields an object has ask for beside them (`dependentRequired`) and it leaves out. */
const missingBeside = (asked: unknown, fields: Fields): string[] =>
	isPlainObject(asked)
		? Object.entries(asked).flatMap(([k, names]) =>
				Object.hasOwn(fields, k) ? missingOf(names, fields) : []
			)
		: [];

/** Gives, for a keyword that asks for fields, the ones an object leaves out, one error of the checker's for each. */
const ASKS_FOR: Partial<
	Record<
		string,
		(
			u: OutputUnit,
			node: Fields | undefined
		) => ((fields: Fields) => string[]) | undefined
	>
> = {
	required: (_, node) => (fields) => missingOf(node?.required, fields),
	dependentRequired: (_, node) => (fields) =>
		missingBeside(node?.dependentRequired, fields),
	// Up to draft 7 it asks for fields, or for a schema, whose own errors follow.
	dependencies: (u, node) =>
		u.error.endsWith('does not match dependant schema.')
			? undefined
			: (fields) => missingBeside(node?.dependencies, fields)
};

/** Matches the location of an error only a field no other rule knows can have. */
const UNEVALUATED = /\/unevaluated(?:Properties|Items)$/;

/**
 * Tells whether `u` calls a value unknown only because of the error `last`: a rule that fails says nothing of the
 * fields it names, so each of them would be told of as one the schema doesn't have.
 */
function unknownOnlySince(
	last: OutputUnit,
	u: OutputUnit,
	schema: string
): boolean {
	const holder = u.instanceLocation.slice(
		0,
		u.instanceLocation.lastIndexOf('/')
	);
	return (
		last.keywordLocation.startsWith(`${schema}/`)
		&& `${last.instanceLocation}/`.startsWith(`${holder}/`)
	);
}
