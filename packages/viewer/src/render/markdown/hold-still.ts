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

/** Matches what a document's text is made of, but for what editing adds. */
const TEXT =
	'.au-markdown > :not(.au-prose-hidden, .au-prose-insert, .au-list-tools), .au-table';

/** Finds the first element of a document, of its text unless said, that the reader sees the start of, and where that is. */
export function firstInView(page: Element | undefined, among = TEXT) {
	const by = page && scrollerOf(page);
	if (!by) return undefined;
	const top =
		by === document.scrollingElement ? 0 : by.getBoundingClientRect().top;
	for (const el of page.querySelectorAll(among)) {
		const { y, height } = el.getBoundingClientRect();
		if (height && y >= top) return { el, y };
	}
	return undefined;
}

/** Counts the frames in which heights still settle. */
const FRAMES = 3;

/** Holds the room added under each document's end, so a page that got shorter there can stay where it is. */
const rooms = new WeakMap<HTMLElement, number>();

/** Sets the room under the document's end. */
function setRoom(page: HTMLElement, room: number) {
	if (room > 0) rooms.set(page, room);
	else rooms.delete(page);
	page.style.paddingBlockEnd = room > 0 ? `${room}px` : '';
}

/** Takes away the room under the document's end that is out of sight: nothing moves as it goes. */
function trimRoom(page: HTMLElement, by: Element) {
	const room = rooms.get(page);
	if (!room) return;
	const unseen = by.scrollHeight - by.clientHeight - by.scrollTop;
	if (unseen >= 1) setRoom(page, room - Math.min(room, Math.floor(unseen)));
}

/** Adds room under the document `el` is in, taken away as the reader scrolls up from it. */
function addRoom(el: Element, by: Element, more: number) {
	const page = el.closest<HTMLElement>('.au-markdown-doc');
	if (!page) return;
	const had = rooms.get(page);
	setRoom(page, (had ?? 0) + Math.ceil(more));
	if (had) return;
	const on = by === document.scrollingElement ? document : by;
	const scrolled = () => {
		if (page.isConnected) trimRoom(page, by);
		if (!page.isConnected || !rooms.has(page))
			on.removeEventListener('scroll', scrolled);
	};
	on.addEventListener('scroll', scrolled);
}

/**
 * Scrolls the page around `el` so that `now`, a height on the screen, is at `y`, until the heights have settled.
 * Where `now` gives none, nothing scrolls in that frame.
 */
export function holdStill(
	el: Element,
	y: number,
	now: () => number | undefined
) {
	let left = FRAMES;
	const hold = () => {
		if (!el.isConnected) return;
		const by = scrollerOf(el);
		/** Gives how far below its place it is. */
		const off = () => (now() ?? y) - y;
		const down = off();
		if (by && Math.abs(down) > 1) {
			by.scrollBy({ top: down, behavior: 'instant' });
			const short = off();
			if (short > 1) {
				addRoom(el, by, short);
				by.scrollBy({ top: short, behavior: 'instant' });
			}
		}
		if (left-- > 0) requestAnimationFrame(hold);
		else {
			const page = el.closest<HTMLElement>('.au-markdown-doc');
			if (page && by) trimRoom(page, by);
		}
	};
	hold();
}

/** Limits how long (ms) after a field was left its text may take to be written and shown: later, the reader is elsewhere. */
const WAITS = 3000;

/** Holds what the reader went on to from a field, by the document it is in. */
const wentTo = new WeakMap<Element, { target: Element; until: number }>();

/** Notes that the reader left a field in `page` for `target`, for `stillPage` to hold as the field closes. */
export const leftFor = (page: Element, target: Element) =>
	void wentTo.set(page, { target, until: Date.now() + WAITS });

/** Holds how to find the line the cursor is on, by the field: undefined where the field hasn't the keyboard. */
export const cursorTops = new WeakMap<Element, () => number | undefined>();

/** Finds the height of the cursor's line in the field of `page` that has the keyboard. */
function cursorTop(page: Element) {
	for (const field of page.querySelectorAll('.au-prose-field')) {
		const top = cursorTops.get(field)?.();
		if (top !== undefined) return top;
	}
	return undefined;
}

/**
 * Notes where on the screen the place is that the reader went on to from a field in `page`: the cursor in the next
 * field, else what was pressed. Gives what to call once the page has changed (the field left closed, its text shown),
 * which holds that place there. Undefined where no field was left just now: nothing is held.
 */
export function stillPage(
	page: Element | null | undefined
): (() => void) | undefined {
	const went = page && wentTo.get(page);
	if (!went || Date.now() > went.until) return undefined;
	const cursor = cursorTop(page);
	if (cursor !== undefined)
		return () => holdStill(page, cursor, () => cursorTop(page));
	const topOf = (el: Element | null | undefined) =>
		el?.isConnected && el.getClientRects().length
			? el.getBoundingClientRect().top
			: undefined;
	const { target } = went;
	const y = topOf(target);
	if (y === undefined) return undefined;
	return () =>
		holdStill(page, y, () => {
			if (target.isConnected) return topOf(target);
			// A task's box, drawn anew: the keyboard is on the new one.
			const { activeElement: on } = page.getRootNode() as Document | ShadowRoot;
			return on?.tagName === target.tagName && page.contains(on)
				? topOf(on)
				: undefined;
		});
}
