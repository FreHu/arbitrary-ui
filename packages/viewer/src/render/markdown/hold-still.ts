// Keeps the place the reader looks at where it is on the screen while a text on the page is replaced by a field.
// Its height is known only bit by bit: an editor estimates the lines out of sight until it has drawn them.

/** Finds what scrolls the page around `el`. */
function scrollerOf(el: Element): Element | null {
	for (let up = el.parentElement; up; up = up.parentElement)
		if (
			up.scrollHeight > up.clientHeight
			&& /auto|scroll/.test(getComputedStyle(up).overflowY)
		)
			return up;
	const root = el.getRootNode();
	if (root instanceof ShadowRoot) return scrollerOf(root.host);
	return document.scrollingElement;
}

/** Tells whether the top of `el` is not scrolled out of sight: held there, the page needs no scrolling for what opens in it. */
export function topInView(el: Element) {
	const { top } = el.getBoundingClientRect();
	const by = scrollerOf(el);
	const from =
		by && by !== document.scrollingElement ? by.getBoundingClientRect().top : 0;
	return top >= from;
}

/** Counts the frames in which heights still settle. */
const FRAMES = 3;

/** Scrolls the page around `el` so that `now`, a height on the screen, is at `y`, until the heights have settled. */
export function holdStill(
	el: Element,
	y: number,
	now: () => number | undefined
) {
	let left = FRAMES;
	const hold = () => {
		const at = el.isConnected ? now() : undefined;
		if (at === undefined) return;
		const off = at - y;
		if (Math.abs(off) > 1)
			scrollerOf(el)?.scrollBy({ top: off, behavior: 'instant' });
		if (left-- > 0) requestAnimationFrame(hold);
	};
	hold();
}
