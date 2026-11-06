// localStorage throws when it is unavailable (private mode, blocked site data) or full.

export function load(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

export function save(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* storage unavailable or full */
	}
}

export function remove(key: string) {
	try {
		localStorage.removeItem(key);
	} catch {
		/* storage unavailable */
	}
}

/** `raw` when it is one of `allowed`, else `fallback`: stored values may be stale or edited. */
export function oneOf<const T extends string>(
	raw: string | null,
	allowed: readonly T[],
	fallback: T
): T {
	return allowed.find((a) => a === raw) ?? fallback;
}
