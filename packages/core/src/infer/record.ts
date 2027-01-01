/**
 * Reads `o[k]` only where `o` has it as its own field: never what every object inherits, which names
 * met in data, options or files can ask for (`constructor`, `toString`, `__proto__`). For tables looked
 * up by such a name.
 */
export const own = <T>(
	o: Readonly<Record<string, T>>,
	k: string
): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined);

/** Sets `o[k]`, also `__proto__`, as JSON.parse does: an own field, never the prototype. */
export function setOwn(o: object, k: string | number, value: unknown): void {
	if (k === '__proto__')
		Object.defineProperty(o, k, {
			value,
			enumerable: true,
			writable: true,
			configurable: true
		});
	else (o as Record<string | number, unknown>)[k] = value;
}

/**
 * Copies each source's fields onto `target`, as Object.assign does, but one named `__proto__` as a field, never the
 * prototype. For merging tables keyed by names from data or files: a mask under such a name must not go.
 */
export function assignOwn<T extends object>(
	target: T,
	...sources: (object | undefined)[]
): T {
	for (const source of sources)
		for (const [k, value] of Object.entries(source ?? {}))
			setOwn(target, k, value);
	return target;
}

/**
 * Gives `o`'s own field `k`, made by `make` where it has none, for a table built up by names met in data:
 * `o[k] ??= …` would take what every object inherits for a field that is there, and write into that.
 */
export function ownOrMade<T>(
	o: Record<string, T>,
	k: string,
	make: () => NoInfer<T>
): T {
	let value = own(o, k);
	if (value === undefined) setOwn(o, k, (value = make()));
	return value;
}

/**
 * Builds an object of `keys`, each holding `valueAt(i)`; an undefined value leaves its key out. Assigns
 * in a loop: Object.fromEntries over a pair per field costs ~7x as much, per row of a table.
 */
export function recordOf(
	keys: readonly string[],
	valueAt: (i: number) => unknown
): Record<string, unknown> {
	const o: Record<string, unknown> = {};
	for (let i = 0; i < keys.length; i++) {
		const v = valueAt(i);
		if (v !== undefined) setOwn(o, keys[i], v);
	}
	return o;
}
