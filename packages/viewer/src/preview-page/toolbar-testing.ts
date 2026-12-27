/** Gives a store for the toolbar's picks, which several pages may share; `values` holds what is in it. */
export function storage() {
	const values = new Map<string, string>();
	return {
		values,
		load: (key: string) => values.get(key) ?? null,
		save: (key: string, value: string) => void values.set(key, value)
	};
}
