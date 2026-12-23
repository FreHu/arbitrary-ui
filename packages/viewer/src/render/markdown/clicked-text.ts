// Finds where in an element's markdown a click on its text was meant: in the text nearest to the click, so one
// beside a line or between two lines counts for the nearest of them, never for the markup before it.
import { itemsIn } from './list-text';

/** Holds a place in the text an element shows, with the top of its line on the screen. */
export interface ShownText {
	node: Text;
	offset: number;
	top: number;
}

/** Gives how far `at` is outside `from`…`to`. */
const outside = (at: number, from: number, to: number) =>
	Math.max(from - at, at - to, 0);

/** Finds the place in `el`'s text the browser puts a cursor at for a point; undefined where that is not in a text. */
function caretAt(el: Element, x: number, y: number) {
	const root = el.getRootNode();
	const shadow = root instanceof ShadowRoot ? [root] : [];
	const at = document.caretPositionFromPoint?.(x, y, { shadowRoots: shadow });
	const node = at?.offsetNode;
	// The line breaks between two items are a text too, drawn nowhere.
	if (!(node instanceof Text) || !el.contains(node) || !node.data.trim())
		return undefined;
	return { node, offset: at!.offset };
}

/** Finds the place in `el`'s text nearest to a point: in the nearest line, then along it. */
export function textAt(
	el: Element,
	x: number,
	y: number
): ShownText | undefined {
	let best: { node: Text; r: DOMRect; down: number; right: number } | undefined;
	const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	for (let n = texts.nextNode(); n; n = texts.nextNode()) {
		const node = n as Text;
		if (!node.data.trim()) continue;
		range.selectNodeContents(node);
		for (const r of range.getClientRects()) {
			if (!r.width) continue;
			const down = outside(y, r.top, r.bottom);
			const right = outside(x, r.left, r.right);
			if (
				!best
				|| down < best.down
				|| (down === best.down && right < best.right)
			)
				best = { node, r, down, right };
		}
	}
	if (!best) return undefined;
	const { node, r } = best;
	const inside = Math.min(Math.max(x, r.left + 0.5), r.right - 0.5);
	const at = caretAt(el, inside, (r.top + r.bottom) / 2);
	if (at?.node === node) return { ...at, top: r.top };
	// Something lies over it.
	const offset = x > (r.left + r.right) / 2 ? node.data.length : 0;
	return { node, offset, top: r.top };
}

/** Counts the characters of `el`'s text before a place in it. */
function shownBefore(el: Element, { node, offset }: ShownText) {
	const r = document.createRange();
	r.setStart(el, 0);
	r.setEnd(node, offset);
	return r.toString().length;
}

/** Holds how many characters beside the click are looked for in the markdown. */
const BESIDE = 16;

/**
 * Finds a run of the shown text in the markdown, or gives -1: the third there where the one that starts at `at` is
 * the third shown.
 */
function sameRun(source: string, shown: string, run: string, at: number) {
	let found = -1;
	for (
		let n = shown.indexOf(run);
		n >= 0 && n <= at;
		n = shown.indexOf(run, n + 1)
	) {
		const next = source.indexOf(run, found + 1);
		if (next < 0) break;
		found = next;
	}
	return found;
}

/**
 * Finds where in the markdown the text before the click ends: the longest run of the last few
 * characters shown that the markdown holds once markup is between words. At the start of a line, finds
 * the text after the click instead. Without a click in the text, gives the markdown's end.
 */
export function caretIn(source: string, shown: string, offset?: number) {
	if (offset === undefined) return source.length;
	for (let n = Math.min(BESIDE, offset); n > 0; n--) {
		const run = shown.slice(offset - n, offset);
		if (!run.trim() || /\n\s*$/.test(run)) break;
		const at = sameRun(source, shown, run, offset - n);
		if (at >= 0) return at + n;
	}
	const next = offset + /^\s*/.exec(shown.slice(offset))![0].length;
	const after = shown.slice(next, next + BESIDE);
	for (let n = after.length; n > 0; n--) {
		const at = sameRun(source, shown, after.slice(0, n), next);
		if (at >= 0) return at;
	}
	return 0;
}

/** Finds where in `el`'s markdown a place in its text is. */
export const caretOf = (el: Element, source: string, at?: ShownText) =>
	caretIn(source, el.textContent ?? '', at && shownBefore(el, at));

/**
 * Finds where in the markdown of a list's item a place in its text is: in the sub-item it is in, so a word
 * that several items hold lands in the right one, and after the item's markup.
 */
export function caretInItem(li: HTMLLIElement, source: string, at: ShownText) {
	const lines = source.split('\n');
	const items = itemsIn(lines.map((t) => ({ t })));
	const shown = [li, ...li.querySelectorAll('li')];
	const own = at.node.parentElement?.closest('li');
	const n = own ? shown.indexOf(own) : -1;
	// Read otherwise than the page does (`- - a`, HTML): found in the whole item.
	if (!own || n < 0 || items.length !== shown.length) {
		const start = items[0]?.start ?? 0;
		return start + caretOf(li, source.slice(start), at);
	}
	const { first, last, start } = items[n];
	const from = lines.slice(0, first).join('\n').length + (first && 1) + start;
	const to = lines.slice(0, last + 1).join('\n').length;
	return from + caretOf(own, source.slice(from, to), at);
}
