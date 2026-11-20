// localStorage throws when it is unavailable (private mode, blocked site data) or full.

export function load(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

/** Tells whether it was kept: false where storage is unavailable or full, and the old value stands. */
export function trySave(key: string, value: string): boolean {
	try {
		localStorage.setItem(key, value);
		return true;
	} catch {
		return false;
	}
}

export function save(key: string, value: string) {
	trySave(key, value);
}

export function remove(key: string) {
	try {
		localStorage.removeItem(key);
	} catch {
		/* storage unavailable */
	}
}

/** Removes every key that starts with `prefix`: what was kept for something now gone. */
export function removeStarting(prefix: string) {
	try {
		const keys = Object.keys(localStorage).filter((k) => k.startsWith(prefix));
		for (const k of keys) localStorage.removeItem(k);
	} catch {
		/* storage unavailable */
	}
}

/**
 * Returns the JSON stored under `key` when `is` takes it, else `fallback`: stored values may be an older
 * build's or edited, and a value of another shape would fail where it is used.
 */
export function loadJson<T>(
	key: string,
	is: (v: unknown) => v is T,
	fallback: T
): T {
	const raw = load(key);
	if (raw === null) return fallback;
	try {
		const v: unknown = JSON.parse(raw);
		return is(v) ? v : fallback;
	} catch {
		return fallback;
	}
}

export const isString = (v: unknown): v is string => typeof v === 'string';

/** Builds a guard for an array of what `is` takes. */
export const arrayOf =
	<T>(is: (v: unknown) => v is T) =>
	(v: unknown): v is T[] =>
		Array.isArray(v) && v.every(is);

/** Builds a guard for an object whose every value `is` takes. */
export const recordOf =
	<T>(is: (v: unknown) => v is T) =>
	(v: unknown): v is Record<string, T> =>
		typeof v === 'object'
		&& v !== null
		&& !Array.isArray(v)
		&& Object.values(v).every(is);

/** Returns `raw` when it is one of `allowed`, else `fallback`: stored values may be stale or edited. */
export function oneOf<const T extends string>(
	raw: string | null,
	allowed: readonly T[],
	fallback: T
): T {
	return allowed.find((a) => a === raw) ?? fallback;
}
