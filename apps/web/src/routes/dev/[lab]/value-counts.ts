/** Counts each top-level field's values as written, for the formula box's note on a text that differs only in case. */
export function valueCounts(
	items: readonly Record<string, unknown>[]
): (field: string) => ReadonlyMap<unknown, number> | undefined {
	const counts = new Map<string, Map<unknown, number>>();
	for (const item of items)
		for (const [k, v] of Object.entries(item)) {
			const c = counts.get(k) ?? new Map<unknown, number>();
			c.set(v, (c.get(v) ?? 0) + 1);
			counts.set(k, c);
		}
	return (field) => counts.get(field);
}
