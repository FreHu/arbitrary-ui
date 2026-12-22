// Finds the name someone meant when the one they wrote names nothing: a field a formula reads, an
// aui file's key.
import { isInternalKey } from './guards';

/** Counts the edits that turn one name into another: Levenshtein's distance, on short names. */
function distance(a: string, b: string): number {
	let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const current = [i];
		for (let j = 1; j <= b.length; j++)
			current[j] = Math.min(
				previous[j] + 1,
				current[j - 1] + 1,
				previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
			);
		previous = current;
	}
	return previous[b.length];
}

/**
 * Finds the name closest to one written: the same but for case first, else within two edits. Leaves
 * out the app's own columns, which nobody can write.
 */
export function closestName(
	name: string,
	names: Iterable<string>
): string | undefined {
	let best: string | undefined;
	let bestDistance = 3;
	for (const n of names) {
		if (isInternalKey(n)) continue;
		if (n.toLowerCase() === name.toLowerCase()) return n;
		const d = distance(name.toLowerCase(), n.toLowerCase());
		if (d < bestDistance && d < Math.max(name.length, 2)) {
			best = n;
			bestDistance = d;
		}
	}
	return best;
}

/** Describes a name that names nothing, with the closest one there is. */
export interface UnknownName {
	name: string;
	suggestion?: string;
}

/** Lists the names in `written` that `known` lacks, in the order written, each with the closest known one. */
export function unknownNames(
	written: Iterable<string>,
	known: ReadonlySet<string>
): UnknownName[] {
	const out: UnknownName[] = [];
	for (const name of written) {
		if (known.has(name)) continue;
		const suggestion = closestName(name, known);
		out.push(suggestion === undefined ? { name } : { name, suggestion });
	}
	return out;
}

/** Says a name names nothing, and what to write instead where one is close: `"amount" (did you mean "Amount"?)`. */
export function unknownNameText({ name, suggestion }: UnknownName): string {
	// Quotes a name as JSON writes it; a name is always text, so no BigInt can reach JSON.stringify.
	const quoted = (s: string) => JSON.stringify(s); // eslint-disable-line no-restricted-properties
	return suggestion === undefined
		? quoted(name)
		: `${quoted(name)} (did you mean ${quoted(suggestion)}?)`;
}
