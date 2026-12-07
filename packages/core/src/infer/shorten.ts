/**
 * Cuts `text` to at most `max` code units, stepping back one where the cut would split an emoji or
 * another character written as two code units.
 */
export function cutText(text: string, max: number): string {
	if (text.length <= max) return text;
	const last = text.charCodeAt(max - 1);
	return text.slice(0, last >= 0xd800 && last <= 0xdbff ? max - 1 : max);
}

/** Counts the characters of `text` past its first `shown` code units, an emoji as one. */
export const charsAfter = (text: string, shown: number): number =>
	Array.from(text.slice(shown)).length;

/**
 * Cuts `text` to at most `max` characters, ending in `…` where it cut, so a long value doesn't stretch a
 * tooltip, a menu or a list. Never splits an emoji or another character written as two code units, and
 * drops the space the cut leaves before the `…`.
 */
export function shorten(text: string, max: number): string {
	if (text.length <= max) return text;
	return `${cutText(text, max - 1).trimEnd()}…`;
}

/** Joins a text's lines and runs of spaces into one line, for a place that shows one. */
export const oneLine = (text: string): string =>
	text.replace(/\s+/g, ' ').trim();
