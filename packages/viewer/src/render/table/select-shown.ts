import { shownPart, type ShownPart } from '@arbitrary-ui/core/infer/as-shown';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { QueryResult } from '@arbitrary-ui/core/infer/jsonpath';

/** Says what the select option leaves to show: the document, a part of it, a note instead, or a wait. */
export type Shown =
	| ShownPart
	| { pending: true }
	| { deeperThan: number }
	| { none: true };

/**
 * Picks what shows, and where it sits in the document (shownPart). Several matches are a list with
 * no place in it (`path` unset): paths inside it are the list's own. A query that failed for any
 * other reason than the document's depth is a bug, logged by `QuerySelect`: the whole document
 * shows. `found` is the last finished run; one for another query counts as still running.
 * `auiOptions` masks what shows; unset, it shows as read.
 */
export function selectShown(
	value: unknown,
	path: Path,
	query: string | undefined,
	found: { query: string; result: QueryResult } | undefined,
	auiOptions: AuiOptions | undefined
): Shown {
	if (!query) return shownPart(value, path, undefined, auiOptions);
	if (found?.query !== query) return { pending: true };
	if ('error' in found.result) {
		const { deeperThan } = found.result.error;
		return deeperThan === undefined
			? shownPart(value, path, undefined, auiOptions)
			: { deeperThan };
	}
	const { matches } = found.result;
	if (!matches.length) return { none: true };
	return shownPart(value, path, matches, auiOptions);
}
