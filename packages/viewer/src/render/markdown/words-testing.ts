// Finds where words are on the screen, for specs that hold them still as a block opens.
import { editing } from '../../document/value-edits-testing';

/** Shows a markdown file with Edit on, its fonts loaded. */
export async function showMarkdownFile(text: string) {
	const shown = editing(text, 'shop.md');
	await document.fonts.ready;
	return shown;
}

/** Holds a text that wraps over several lines. */
export const LONG = 'long '.repeat(60).trim();

/**
 * Finds where the first letter of each word shown in `root` is, by the word, one that comes again with a `+` for
 * each time before.
 */
export function wordPlaces(root: Element): Map<string, DOMRect> {
	const at = new Map<string, DOMRect>();
	const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let n = texts.nextNode(); n; n = texts.nextNode())
		for (const m of n.nodeValue!.matchAll(/\p{L}{3,}/gu)) {
			const r = document.createRange();
			r.setStart(n, m.index);
			r.setEnd(n, m.index + 1);
			const rect = r.getBoundingClientRect();
			if (!rect.width) continue;
			let name = m[0];
			while (at.has(name)) name += '+';
			at.set(name, rect);
		}
	return at;
}
