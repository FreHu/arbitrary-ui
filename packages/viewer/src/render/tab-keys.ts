import { wrapIndex } from './clamp';

/**
 * Finds the tab a key moves to in a row of `count` tabs from the one at `at`, as a tab list's keys
 * do: arrows to the next or previous (round the ends), Home and End to the first or last.
 * Returns undefined for any other key.
 */
export function tabAfterKey(
	key: string,
	at: number,
	count: number
): number | undefined {
	return {
		ArrowRight: wrapIndex(at + 1, count),
		ArrowLeft: wrapIndex(at - 1, count),
		Home: 0,
		End: count - 1
	}[key];
}
