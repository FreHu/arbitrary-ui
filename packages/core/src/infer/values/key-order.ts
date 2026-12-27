// Remembers the order an object's keys have in their file where JavaScript lists them otherwise: whole numbers
// first, so sheets named 2026 and 2025 would come before Summary. Kept by the object, and carried to its copies,
// as written digits are (written-digits.ts).

const ORDER = new WeakMap<object, readonly string[]>();

/** Remembers the order of `holder`'s keys. */
export const rememberOrder = (holder: object, keys: readonly string[]) =>
	void ORDER.set(holder, keys);

/** Carries the order of `from`'s keys to `to`, a copy of it. */
export function keepOrder(from: object, to: object) {
	const keys = ORDER.get(from);
	if (keys) ORDER.set(to, keys);
}

/** Lists an object's entries in its file's order: what lists a document's fields goes through it. */
export function entriesInOrder<T>(value: Record<string, T>): [string, T][] {
	const keys = ORDER.get(value);
	if (!keys) return Object.entries(value);
	const first = keys.filter((k) => Object.hasOwn(value, k));
	const known = new Set(first);
	return [
		...first.map((k): [string, T] => [k, value[k]]),
		...Object.entries(value).filter(([k]) => !known.has(k))
	];
}
