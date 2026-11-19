// Decides what a search walks into and what it reads as text: shared by every search over a document.

export const isBranch = (v: unknown): v is object =>
	typeof v === 'object' && v !== null && !(v instanceof Date);

/** Turns a value that isn't an object or list into text to search. */
export function leafText(v: unknown): string | undefined {
	if (typeof v === 'string') return v;
	if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean')
		return String(v);
	if (v === null) return 'null';
	if (v instanceof Date) return v.toISOString();
	return undefined;
}
