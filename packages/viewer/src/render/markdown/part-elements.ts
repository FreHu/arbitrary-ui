// Tells the elements of a rendered text block by the part of the text they come from: each part's place is marked in the
// HTML by a comment before it (core's text-parts.ts). Counting elements would name a neighbor's, as a block of HTML
// makes any number of them.
import { PLACE_COMMENT } from '@arbitrary-ui/core/infer/markdown/text-parts';

/** Holds a part of the text by its place among its block's parts, with what it drew. */
export interface PartElements {
	at: number;
	/** Holds its top-level elements: one, but for a block of HTML. */
	els: HTMLElement[];
	/** Says it is a block of HTML. */
	html: boolean;
	/** Marks where it starts. */
	place: Comment;
}

/** Matches what stands among a text's elements and is none of them: footnotes, an open field, what editing adds. */
export const NOT_TEXT =
	'section[data-footnotes], .au-prose-field, .au-prose-insert, .au-list-tools, .au-prose-hidden';

/** Lists the comments that mark, in a rendered text block, where a part stands that draws nothing, in order. */
export const hiddenPlaces = (node: Element) =>
	[...node.childNodes].filter(
		(n): n is Comment =>
			n instanceof Comment && n.data.startsWith(`${PLACE_COMMENT}h`)
	);

/** Finds the comments that mark places in a rendered text block, by what each says: `h0`, `i2`. */
export function placesIn(node: Element): Map<string, Comment> {
	const out = new Map<string, Comment>();
	const comments = document.createTreeWalker(node, NodeFilter.SHOW_COMMENT);
	for (let n = comments.nextNode(); n; n = comments.nextNode()) {
		const { data } = n as Comment;
		if (data.startsWith(PLACE_COMMENT))
			out.set(data.slice(PLACE_COMMENT.length), n as Comment);
	}
	return out;
}

const isPlace = (n: Node): n is Comment =>
	n instanceof Comment
	&& /[px]\d/.test(n.data)
	&& n.data.startsWith(PLACE_COMMENT);

/**
 * Lists the parts of a rendered text block with their elements. A part whose next one isn't beside it is left out: a
 * browser put that one inside an element left open, so where this part ends isn't known. With `wrap`, text
 * that stands in no element (of a `<center>`, which isn't allowed) gets one.
 */
export function partElements(node: Element, wrap = false): PartElements[] {
	const parts: PartElements[] = [];
	for (const n of [...node.childNodes]) {
		if (isPlace(n)) {
			const name = n.data.slice(PLACE_COMMENT.length);
			parts.push({
				at: Number(name.slice(1)),
				els: [],
				html: name[0] === 'x',
				place: n
			});
			continue;
		}
		const part = parts.at(-1);
		if (!part) continue;
		if (n instanceof HTMLElement && !n.matches(NOT_TEXT)) part.els.push(n);
		else if (wrap && part.html && n instanceof Text && n.data.trim()) {
			const el = document.createElement('span');
			n.replaceWith(el);
			el.append(n);
			part.els.push(el);
		}
	}
	let all = 0;
	const places = document.createTreeWalker(node, NodeFilter.SHOW_COMMENT);
	for (let n = places.nextNode(); n; n = places.nextNode())
		if (isPlace(n)) all++;
	return parts.filter(({ at }, i) => (parts[i + 1]?.at ?? all) === at + 1);
}
