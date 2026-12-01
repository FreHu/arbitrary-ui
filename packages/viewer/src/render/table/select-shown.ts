import type { Path } from '@arbitrary-ui/core/infer/aui';
import {
	selectedValue,
	type QueryResult
} from '@arbitrary-ui/core/infer/jsonpath';

/** Says what the select option leaves to show: the document, a part of it, a note instead, or a wait. */
export type Shown =
	| { value: unknown; path?: Path; count?: number }
	| { pending: true }
	| { deeperThan: number }
	| { none: true };

/**
 * Picks what shows, and where it sits in the document. Several matches are a list with no place in
 * it (`path` unset): paths inside it are the list's own. A query that failed for any other reason
 * than the document's depth is a bug, logged by `QuerySelect`: the whole document shows.
 * `found` is the last finished run; one for another query counts as still running. `mask` masks a
 * match's value by its path in the document.
 */
export function selectShown(
	value: unknown,
	path: Path,
	query: string | undefined,
	found: { query: string; result: QueryResult } | undefined,
	mask: (value: unknown, path: Path) => unknown
): Shown {
	if (!query) return { value, path };
	if (found?.query !== query) return { pending: true };
	if ('error' in found.result) {
		const { deeperThan } = found.result.error;
		return deeperThan === undefined ? { value, path } : { deeperThan };
	}
	const { matches } = found.result;
	if (!matches.length) return { none: true };
	const within = matches.map((m) => ({ ...m, path: [...path, ...m.path] }));
	// Each of several masked by its path in the document, which the list no longer knows.
	const one = selectedValue(within, (m) => mask(m.value, m.path));
	return { ...one, count: matches.length };
}
