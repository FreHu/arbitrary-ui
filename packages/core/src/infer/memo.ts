/**
 * Remembers a function's result for long strings. A cell's value is formatted several times
 * per render (the cell, "is it nested?", its summary), and parsing or decoding a megabyte each
 * time adds up. Short strings skip the cache: computing is cheaper than remembering.
 * Holds the most recently used `size` results.
 */
export function memoLong<T>(
	fn: (s: string) => T,
	min = 10_000,
	size = 64
): (s: string) => T {
	const cache = new Map<string, T>();
	return (s) => {
		if (s.length < min) return fn(s);
		if (cache.has(s)) {
			const v = cache.get(s) as T;
			// Re-insert so it counts as recently used.
			cache.delete(s);
			cache.set(s, v);
			return v;
		}
		const v = fn(s);
		cache.set(s, v);
		if (cache.size > size) cache.delete(cache.keys().next().value!);
		return v;
	};
}

/**
 * Remembers the last call's result alone, for what is read of a whole document: a cursor moving through
 * unchanged text, or many paths asked of it, read it once. One and no more: a parsed text takes some 20
 * times its own size, and each edit makes another text. Goes by the text and every other argument; a call
 * that throws leaves what was kept.
 */
export function memoLast<
	By extends (string | number | boolean | undefined)[],
	T
>(fn: (text: string, ...by: By) => T): typeof fn {
	let last: { by: [string, ...By]; made: T } | undefined;
	return (...by) => {
		if (
			last?.by.length !== by.length
			|| by.some((arg, i) => arg !== last!.by[i])
		)
			last = { by, made: fn(...by) };
		return last.made;
	};
}
