// Scrolls to what a find or a jump shows without taking the field the reader types in off the screen.
import { touchPointer } from '@arbitrary-ui/core/i18n/touch-words';
import { activeElement } from './active-element';
import { takesTyping } from './typing';
import { visiblePart } from './viewport';

/**
 * Brings `el` into view: in the `center`, or by the `nearest` edge of the boxes around it.
 *
 * While the reader types with a finger's keyboard, only those boxes and the page scroll, to what
 * shows of them beside the search. `scrollIntoView` would also move what shows over the page (the
 * visual viewport, which the keyboard made small), and take the field off it. The field wins over
 * what it found.
 */
export function bringIntoView(el: Element, block: 'center' | 'nearest') {
	const field = activeElement();
	if (!field || !takesTyping(field) || !touchPointer()) {
		el.scrollIntoView({ block, inline: 'nearest' });
		return;
	}
	const free = block === 'center' ? beside(field) : undefined;
	/** Says how far to scroll for `el` to sit in `frame`, up and down. */
	const toward = (frame: Span) => {
		const r = el.getBoundingClientRect();
		if (block === 'center') return middle(r) - middle(frame);
		if (r.top < frame.top) return r.top - frame.top;
		return r.bottom > frame.bottom
			? Math.min(r.bottom - frame.bottom, r.top - frame.top)
			: 0;
	};
	for (let box = parentOf(el); box; box = parentOf(box)) {
		if (box === document.scrollingElement || !scrolls(box)) continue;
		const frame = uncovered(box, el);
		const r = el.getBoundingClientRect();
		const left =
			r.left < frame.left
				? r.left - frame.left
				: Math.max(0, Math.min(r.right - frame.right, r.left - frame.left));
		// The part of the box that shows, where that holds a line or two.
		const part = free && {
			top: Math.max(frame.top, free.top),
			bottom: Math.min(frame.bottom, free.bottom)
		};
		const aim = part && part.bottom - part.top > ROOM ? part : frame;
		box.scrollBy({ top: toward(aim), left, behavior: 'instant' });
	}
	if (!free) return;
	const from = scrollY;
	const was = field.getBoundingClientRect();
	const far = toward(free);
	scrollBy({ top: far, behavior: 'instant' });
	const shows = screenSpan();
	const now = field.getBoundingClientRect();
	if (now.top >= shows.top && now.bottom <= shows.bottom) return;
	// The field moved off the screen with the page, which goes only as far as the field has room. Counted
	// from where the page was: a field that sticks moves less than the page, so its own way back is too short.
	const room =
		far > 0
			? Math.min(far, Math.max(0, was.top - shows.top))
			: Math.max(far, Math.min(0, was.bottom - shows.bottom));
	scrollTo({ top: from + room, behavior: 'instant' });
}

/** Holds a stretch of the screen, up and down. */
interface Span {
	top: number;
	bottom: number;
}

/** Finds what of `box` its rows show in: a table's heading and totals stick over them. */
function uncovered(box: Element, el: Element): DOMRect {
	const frame = box.getBoundingClientRect();
	const edge = (part: string) => {
		const stuck = box.querySelector(`:scope > table > ${part} > tr > *`);
		return stuck && !stuck.closest(part)!.contains(el)
			? stuck.getBoundingClientRect()
			: undefined;
	};
	const top = Math.max(frame.top, edge('thead')?.bottom ?? frame.top);
	const bottom = Math.min(frame.bottom, edge('tfoot')?.top ?? frame.bottom);
	return new DOMRect(frame.x, top, frame.width, bottom - top);
}

/** Sets how much room, in px, is enough to aim at. */
const ROOM = 40;

const middle = (r: Span) => (r.top + r.bottom) / 2;

/** Finds what shows of the page, which a phone's keyboard makes small. */
function screenSpan(): Span {
	const { top, height } = visiblePart();
	return { top, bottom: top + height };
}

/**
 * Finds what shows between the search `field` is in and the far side of the screen: the search lies
 * over the page, its matches with it. Where that leaves too little to aim at, all that shows.
 */
function beside(field: Element): Span {
	const shows = screenSpan();
	const taken = (
		field.closest('[role=search]') ?? field
	).getBoundingClientRect();
	const rest =
		middle(taken) < middle(shows)
			? { top: taken.bottom, bottom: shows.bottom }
			: { top: shows.top, bottom: taken.top };
	return rest.bottom - rest.top > ROOM ? rest : shows;
}

/** Finds the element around `el`, out of a shadow root too. */
function parentOf(el: Element): Element | null {
	if (el.parentElement) return el.parentElement;
	const root = el.getRootNode();
	return root instanceof ShadowRoot ? root.host : null;
}

/** Tells whether `box` holds more than it shows, to scroll to. */
function scrolls(box: Element): boolean {
	if (
		box.scrollHeight <= box.clientHeight
		&& box.scrollWidth <= box.clientWidth
	)
		return false;
	const { overflowX, overflowY } = getComputedStyle(box);
	return /auto|scroll/.test(overflowX + overflowY);
}
