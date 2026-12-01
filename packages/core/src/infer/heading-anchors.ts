// Names a markdown heading the way a link reaches it, as GitHub names it. No imports: the markdown
// reader, its options and the viewer's links all use it.

/**
 * Writes a heading's anchor as GitHub links to it: lower case, spaces as hyphens, punctuation
 * dropped, letters of any script kept. `## Over time` → `over-time`.
 */
export function headingAnchor(text: string): string {
	return text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
		.replace(/ /g, '-');
}

/**
 * Writes each of a document's headings' anchors, in order, as GitHub does: a repeated one gets a
 * number from its second on (`install`, `install-1`, `install-2`), past any another heading already
 * took. Links into the file name the second "Install" by `#install-1`.
 */
export function headingAnchors(texts: readonly string[]): string[] {
	const counts = new Map<string, number>();
	return texts.map((text) => {
		const base = headingAnchor(text);
		let anchor = base;
		while (counts.has(anchor)) {
			const n = (counts.get(base) ?? 0) + 1;
			counts.set(base, n);
			anchor = `${base}-${n}`;
		}
		counts.set(anchor, 0);
		return anchor;
	});
}
