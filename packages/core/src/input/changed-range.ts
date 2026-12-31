// Finds what an edit changed, from the text before it and after.
import { sharedEnd, sharedStart } from '../infer/shared-ends';

/**
 * Finds the one range `now` differs from `was` in: from `start`, to `endWas` in `was` and to
 * `endNow` in `now`. Whatever lies before and after it is the same in both, and no \r\n is cut in two.
 */
export function changedRange(was: string, now: string) {
	const shorter = Math.min(was.length, now.length);
	let start = sharedStart(was, now);
	if (start && was[start - 1] === '\r') start--;
	const tail = sharedEnd(was, now, shorter - start);
	let endWas = was.length - tail;
	let endNow = now.length - tail;
	if (
		was[endWas] === '\n'
		&& (was[endWas - 1] === '\r' || now[endNow - 1] === '\r')
	) {
		endWas++;
		endNow++;
	}
	return { start, endWas, endNow };
}
