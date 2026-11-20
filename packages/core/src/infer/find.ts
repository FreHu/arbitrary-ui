// Decides what a search walks into and what it reads as text: shared by every search over a document.

export const isBranch = (v: unknown): v is object =>
	typeof v === 'object' && v !== null && !(v instanceof Date);

/** Turns a value that isn't an object or list into text, to search and to show: `-0`, `NaN` and `Infinity` as they are. */
export function leafText(v: unknown): string | undefined {
	if (typeof v === 'string') return v;
	if (Object.is(v, -0)) return '-0';
	if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean')
		return String(v);
	if (v === null) return 'null';
	if (v instanceof Date) return v.toISOString();
	return undefined;
}
