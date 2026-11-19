// Runs JSONPath (RFC 9535) queries over a parsed document, through json-p3. Filter regexes (`match()`,
// `search()`) run on JavaScript's backtracking engine, so a hostile pattern can hold the thread
// for as long as it likes: where a page runs a query, it runs in a worker it can stop.
import { compile, DetailedJSONPathError, type JSONValue } from 'json-p3';
import { messageOf } from './guards';
import type { Path } from './hints';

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

/** Lists every part of `value` the query finds, in the RFC's order. */
export function runQuery(value: unknown, query: string): QueryResult {
	try {
		const nodes = compile(query).find(value as JSONValue);
		return {
			matches: nodes.map((n) => ({ value: n.value, path: n.location }))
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
