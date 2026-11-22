// Runs JSONPath (RFC 9535) queries over a parsed document, through json-p3. Filter regexes (`match()`,
// `search()`) run on JavaScript's backtracking engine, so a hostile pattern can hold the thread
// for as long as it likes: where a page runs a query, it runs in a worker it can stop.
import { compile, DetailedJSONPathError, type JSONValue } from 'json-p3';
import { messageOf } from './guards';
import type { Path } from './hints';
import { setOwn } from './record';

/** Holds one part of the document a query found, and where it is. */
export interface Match {
	value: unknown;
	path: Path;
}

/** Says why a query can't run: json-p3's message, and where in the query it stopped (0-based). */
export interface QueryError {
	message: string;
	position?: number;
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
 * Returns `value` with each integer past 2^53 as the nearest double, copying only the lists and objects
 * on the way to one; `value` itself when it holds none. json-p3 compares numbers only.
 */
function withDoubles(value: unknown): unknown {
	if (typeof value === 'bigint') return Number(value);
	if (typeof value !== 'object' || value === null) return value;
	if (Array.isArray(value)) {
		let out: unknown[] | undefined;
		for (let i = 0; i < value.length; i++) {
			const v: unknown = value[i];
			const d = withDoubles(v);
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
		const d = withDoubles(v);
		if (d !== v) setOwn((out ??= { ...record }), k, d);
	}
	return out ?? value;
}

/** Finds the value at `path` in `value`. */
function at(value: unknown, path: Path): unknown {
	let v = value;
	for (const step of path) v = Object.getOwnPropertyDescriptor(v, step)?.value;
	return v;
}

/**
 * Lists every part of `value` the query finds, in the RFC's order. A filter compares an integer past
 * 2^53 as the nearest double (`?@.id == 12345678901234567890` finds it, and any id rounding alike);
 * what it finds is the document's own value, exact.
 */
export function runQuery(value: unknown, query: string): QueryResult {
	try {
		// Only a filter (`?`) compares values; any other query finds the same either way.
		const searched = query.includes('?') ? withDoubles(value) : value;
		const nodes = compile(query).find(searched as JSONValue);
		return {
			matches: nodes.map((n) => ({
				value: searched === value ? n.value : at(value, n.location),
				path: n.location
			}))
		};
	} catch (e) {
		return { error: errorOf(e) };
	}
}

/**
 * Builds what a page shows of the matches: one, that value where it is in the document; several, the
 * list of them, a document of its own (no `path`). `item` makes each of the list's items from
 * its match: masking it by its path in the document, which the list no longer knows.
 */
export function selectedValue(
	matches: readonly Match[],
	item: (m: Match) => unknown = (m) => m.value
): {
	value: unknown;
	path?: Path;
} {
	return matches.length === 1
		? { value: matches[0].value, path: matches[0].path }
		: { value: matches.map(item) };
}

/** Returns the query with a caret under where it stopped, for an error printed in a terminal. */
export function pointAt(query: string, position: number | undefined): string {
	if (position === undefined) return query;
	return `${query}\n${' '.repeat(Math.min(position, query.length))}^`;
}
