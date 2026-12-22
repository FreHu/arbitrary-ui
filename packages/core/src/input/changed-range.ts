// Finds what an edit changed, from the text before it and after.

/**
 * Finds the one range `now` differs from `was` in: from `start`, to `endWas` in `was` and to
 * `endNow` in `now`. Whatever lies before and after it is the same in both, and no \r\n is cut in two.
 */
export function changedRange(was: string, now: string) {
	const shorter = Math.min(was.length, now.length);
	let start = 0;
	while (start < shorter && was.charCodeAt(start) === now.charCodeAt(start))
		start++;
	if (start && was[start - 1] === '\r') start--;
	let endWas = was.length;
	let endNow = now.length;
	while (
		endWas > start
		&& endNow > start
		&& was.charCodeAt(endWas - 1) === now.charCodeAt(endNow - 1)
	) {
		endWas--;
		endNow--;
	}
	if (
		was[endWas] === '\n'
		&& (was[endWas - 1] === '\r' || now[endNow - 1] === '\r')
	) {
		endWas++;
		endNow++;
	}
	return { start, endWas, endNow };
}
