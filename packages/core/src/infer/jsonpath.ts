// Runs JSONPath (RFC 9535) queries over a parsed document, through json-p3. Filter regexes (`match()`,
// `search()`) run on JavaScript's backtracking engine, so a hostile pattern can hold the thread
// for as long as it likes: where a page runs a query, it runs in a worker it can stop.
import {
	compile,
	DEFAULT_ENVIRONMENT,
	DetailedJSONPathError,
	jsonpath,
	type JSONPathQuery,
	type JSONValue
} from 'json-p3';
import { messageOf } from './guards';
import type { Path } from './aui';
import { setOwn } from './record';

/** Holds one part of the document a query found, and where it is. */
export interface Match {
	value: unknown;
	path: Path;
}

/**
 * Holds how many levels below the root a query can search. json-p3 counts the root as depth 1 and stops
 * on reaching its `maxRecursionDepth`, so objects that many levels down less two still are searched.
 */
export const QUERY_LEVELS = DEFAULT_ENVIRONMENT.maxRecursionDepth - 2;

/**
 * Says why a query can't run: json-p3's message, and where in the query it stopped (0-based).
 * `deeperThan` is set when the query is valid but the document goes deeper than it can search
 * (`QUERY_LEVELS`), as `$..x` does in a deeply nested file.
 */
export interface QueryError {
	message: string;
	position?: number;
	deeperThan?: number;
}

export type QueryResult = { matches: Match[] } | { error: QueryError };

function errorOf(e: unknown): QueryError {
	if (e instanceof DetailedJSONPathError)
		return { message: e.message, position: e.span.start };
	return { message: messageOf(e) };
}

/** Returns the error of a query, or undefined for one that compiles. */
export function queryError(query: string): QueryError | undefined {
	try {
		compile(query);
		return undefined;
	} catch (e) {
		return errorOf(e);
	}
}

/**
 * Returns `value` with each integer past 2^53 as a double (`toDouble`), copying only the lists and
 * objects on the way to one; `value` itself when it holds none. json-p3 compares numbers only.
 */
function withDoubles(value: unknown, toDouble: (n: bigint) => number): unknown {
	if (typeof value === 'bigint') return toDouble(value);
	if (typeof value !== 'object' || value === null) return value;
	if (Array.isArray(value)) {
		let out: unknown[] | undefined;
		for (let i = 0; i < value.length; i++) {
			const v: unknown = value[i];
			const d = withDoubles(v, toDouble);
			if (d !== v) (out ??= [...value])[i] = d;
		}
		return out ?? value;
	}
	// for…in, not Object.entries: no array per object (a filter over 100k rows: +6 ms against +30).
	const record = value as Record<string, unknown>;
	let out: Record<string, unknown> | undefined;
	for (const k in record) {
		if (!Object.hasOwn(record, k)) continue;
		const v = record[k];
		const d = withDoubles(v, toDouble);
		if (d !== v) setOwn((out ??= { ...record }), k, d);
	}
	return out ?? value;
}

/** Lists the integers past 2^53 a query names outside its strings: json-p3 reads each as the nearest double. */
function bigLiterals(query: string): bigint[] {
	const code = query.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, '""');
	const out: bigint[] = [];
	for (const m of code.matchAll(/(?<![\w.])-?\d{16,}(?![\w.])/g)) {
		const n = BigInt(m[0]);
		if (!Number.isSafeInteger(Number(n))) out.push(n);
	}
	return out;
}

const BITS = new DataView(new ArrayBuffer(8));

/** Returns the double next to `x` away from zero (`up`) or towards it: for numbers past 2^53, never 0. */
function nextDouble(x: number, up: boolean): number {
	BITS.setFloat64(0, x);
	BITS.setBigUint64(0, BITS.getBigUint64(0) + (up ? 1n : -1n));
	return BITS.getFloat64(0);
}

/**
 * Makes how a filter reads an integer past 2^53: as the nearest double, except where a literal of the
 * query rounds to the same double without being equal. Then it is the next double above or below,
 * on its side of the literal, so `==` doesn't find it and `<`, `>` still order it right.
 */
function doublesFor(query: string): (n: bigint) => number {
	const literals = bigLiterals(query);
	if (!literals.length) return Number;
	return (n) => {
		const d = Number(n);
		const near = literals.filter((l) => l !== n && Number(l) === d);
		if (!near.length || literals.includes(n)) return d;
		const above = near.every((l) => n > l);
		if (!above && !near.every((l) => n < l)) return d;
		// Away from zero is up for a positive number, down for a negative one.
		return nextDouble(d, above === d > 0);
	};
}

/** Finds the value at `path` in `value`. */
function at(value: unknown, path: Path): unknown {
	let v = value;
	for (const step of path) v = Object.getOwnPropertyDescriptor(v, step)?.value;
	return v;
}

/**
 * Lists every part of `value` the query finds, in the RFC's order. A filter compares an integer past
 * 2^53 exactly against one the query names (`?@.id == 12345678901234567890` finds it, not an id
 * rounding alike), and as the nearest double against anything else (doublesFor); what it finds is the
 * document's own value, exact.
 */
export function runQuery(value: unknown, query: string): QueryResult {
	let compiled: JSONPathQuery;
	try {
		compiled = compile(query);
	} catch (e) {
		return { error: errorOf(e) };
	}
	try {
		// Only a filter (`?`) compares values; any other query finds the same either way.
		const searched = query.includes('?')
			? withDoubles(value, doublesFor(query))
			: value;
		const nodes = compiled.find(searched as JSONValue);
		return {
			matches: nodes.map((n) => ({
				value: searched === value ? n.value : at(value, n.location),
				path: n.location
			}))
		};
	} catch (e) {
		if (e instanceof jsonpath.JSONPathRecursionError)
			return { error: { message: e.message, deeperThan: QUERY_LEVELS } };
		return { error: errorOf(e) };
	}
}

/** Returns the query with a caret under where it stopped, for an error printed in a terminal. */
export function pointAt(query: string, position: number | undefined): string {
	if (position === undefined) return query;
	return `${query}\n${' '.repeat(Math.min(position, query.length))}^`;
}
