/**
 * Cuts `text` to at most `max` characters, ending in `…` where it cut, so a long value doesn't stretch a
 * tooltip, a menu or a list. Never splits an emoji or another character written as two code units, and
 * drops the space the cut leaves before the `…`.
 */
export function shorten(text: string, max: number): string {
	if (text.length <= max) return text;
	let end = max - 1;
	const last = text.charCodeAt(end - 1);
	if (last >= 0xd800 && last <= 0xdbff) end--;
	return `${text.slice(0, end).trimEnd()}…`;
}

/** Joins a text's lines and runs of spaces into one line, for a place that shows one. */
export const oneLine = (text: string): string =>
	text.replace(/\s+/g, ' ').trim();
