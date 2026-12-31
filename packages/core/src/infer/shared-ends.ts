/** Holds how much two texts are compared at a time, before the characters of the first piece that differs. */
const PIECE = 4096;

/** Counts the characters `a` and `b` start with alike, up to `most`. */
export function sharedStart(
	a: string,
	b: string,
	most = Math.min(a.length, b.length)
): number {
	let n = 0;
	while (n + PIECE <= most && a.slice(n, n + PIECE) === b.slice(n, n + PIECE))
		n += PIECE;
	while (n < most && a.charCodeAt(n) === b.charCodeAt(n)) n++;
	return n;
}

/** Counts the characters `a` and `b` end with alike, up to `most`. */
export function sharedEnd(a: string, b: string, most: number): number {
	let n = 0;
	while (
		n + PIECE <= most
		&& a.slice(a.length - n - PIECE, a.length - n)
			=== b.slice(b.length - n - PIECE, b.length - n)
	)
		n += PIECE;
	while (
		n < most
		&& a.charCodeAt(a.length - 1 - n) === b.charCodeAt(b.length - 1 - n)
	)
		n++;
	return n;
}
