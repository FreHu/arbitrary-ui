/**
 * An object of `keys`, each holding `valueAt(i)`; an undefined value leaves its key out. Assigned
 * in a loop: Object.fromEntries over a pair per field costs ~7x as much, per row of a table. A
 * `__proto__` key is defined as a field, where assigning it would set the prototype.
 */
export function recordOf(
	keys: readonly string[],
	valueAt: (i: number) => unknown
): Record<string, unknown> {
	const o: Record<string, unknown> = {};
	for (let i = 0; i < keys.length; i++) {
		const v = valueAt(i);
		if (v === undefined) continue;
		if (keys[i] === '__proto__')
			Object.defineProperty(o, '__proto__', {
				value: v,
				enumerable: true,
				writable: true,
				configurable: true
			});
		else o[keys[i]] = v;
	}
	return o;
}
