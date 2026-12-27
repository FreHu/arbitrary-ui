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
	valueAt,
	valueAtPointer
} from '../guards';
import { setOwn } from '../record';
import type { Path } from '../aui';
import { schemaDocs, webAddress, withoutDeadRefs } from './schema-refs';

export interface SchemaError {
	/** Locates the value that fails; for a missing required field, where it would be. */
	path: Path;
	/** Names the keyword it fails: `type`, `minimum`, `required`; `false` for a field the schema allows no room for. */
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
	'propertyNames',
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

/** Matches keywords that try subschemas: the tries' errors are theirs, not the value's. */
const TRIES = /\/(?:anyOf|oneOf)\/\d+(?:\/|$)|\/(?:not|contains|if)(?:\/|$)/;

/** Finds the draft the schema names in `$schema`; 2020-12 when it names none. */
function draftOf(schema: unknown): SchemaDraft {
	const s =
		isPlainObject(schema) && typeof schema.$schema === 'string'
			? schema.$schema
			: '';
	if (/draft-0?4/.test(s)) return '4';
	if (/draft-0?[67]/.test(s)) return '7';
	if (s.includes('2019-09')) return '2019-09';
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

/** Finds the schema node at a keyword location's parent, following each `$ref` the location passes through. */
function nodeAt(
	location: string,
	root: unknown,
	target: (ref: string) => unknown
): Record<string, unknown> | undefined {
	let at = root;
	for (const seg of pointerSegments(location)?.slice(0, -1) ?? []) {
		if (seg === '$ref' && isPlainObject(at) && typeof at.$ref === 'string')
			at = target(at.$ref);
		else {
			const hit = valueAtPointer(at, [seg]);
			if (!hit) return undefined;
			at = hit.value;
		}
	}
	return isPlainObject(at) ? at : undefined;
}

export interface Checker {
	/** Holds the schema as registered: each `$ref` knows its target in `lookup`. */
	schema: Schema | boolean;
	/** Holds every registered schema node, by its absolute URI. */
	lookup: Record<string, Schema | boolean>;
	/** Holds the schema and what its canonical references point to (schemaDocs). */
	root: unknown;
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
	const { root, target } = schemaDocs(schema, files);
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
	const live = (doc: unknown, from: string, id: string) =>
		isPlainObject(doc)
			? ({
					...(withoutDeadRefs(doc, from, target, registered) as object),
					$id: id
				} as Schema)
			: (doc as boolean);
	const draft = draftOf(schema);
	// Throws on two files claiming one URI.
	const top = live(schema, '', ROOT);
	const lookup = dereference(top);
	for (const [path, doc] of Object.entries(files))
		if (isPlainObject(doc))
			dereference(live(asNumbers(doc), path, new URL(path, BASE).href), lookup);
	return {
		schema: top,
		lookup,
		root,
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
	const { root, target } = checker;
	const errors: SchemaError[] = [];
	let total = 0;
	/** Holds where each failing value is, as the checker writes a place. */
	const places = new Set<string>();
	/** Counts how many of an object's missing required fields have had their error. */
	const missingSeen = new Map<string, number>();
	for (const u of units) {
		if (WRAPPERS.has(u.keyword) || TRIES.test(u.keywordLocation)) continue;
		total++;
		const missingField = u.keyword === 'required';
		if (!missingField) places.add(u.instanceLocation);
		if (errors.length >= max && !missingField) continue;
		const node = nodeAt(u.keywordLocation, root, target);
		const path = pathOf(u.instanceLocation, value);
		if (missingField) {
			// One error per missing field, in the order `required` lists them: each goes where its field would be.
			const instance = valueAt(value, path);
			const missing = (
				Array.isArray(node?.required) ? node.required : []
			).filter(
				(k): k is string =>
					typeof k === 'string' && !(isPlainObject(instance) && k in instance)
			);
			const key = `${u.instanceLocation} ${u.keywordLocation}`;
			const n = missingSeen.get(key) ?? 0;
			missingSeen.set(key, n + 1);
			places.add(
				missing[n] === undefined
					? u.instanceLocation
					: u.instanceLocation + pointerOf([missing[n]])
			);
			if (errors.length >= max) continue;
			errors.push({
				path: missing[n] === undefined ? path : [...path, missing[n]],
				keyword: 'required'
			});
			continue;
		}
		const e: SchemaError = { path, keyword: u.keyword };
		if (node && u.keyword in node) e.expected = node[u.keyword];
		// Draft 4 writes an exclusive bound as a flag beside it: the error is the exclusive one.
		const flag = { minimum: 'exclusiveMinimum', maximum: 'exclusiveMaximum' }[
			u.keyword
		];
		if (flag && node?.[flag] === true) e.keyword = flag;
		if (u.keyword === 'type') e.actual = typeName(valueAt(value, path));
		errors.push(e);
	}
	return { errors, total, values: places.size };
}
