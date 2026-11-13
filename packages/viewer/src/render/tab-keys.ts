/**
 * The tab a key moves to in a row of `count` tabs from the one at `at`, as a tab list's keys
 * do: arrows to the next or previous (round the ends), Home and End to the first or last.
 * Undefined for any other key.
 */
export function tabAfterKey(
	key: string,
	at: number,
	count: number
): number | undefined {
	return {
		ArrowRight: (at + 1) % count,
		ArrowLeft: (at - 1 + count) % count,
		Home: 0,
		End: count - 1
	}[key];
}
