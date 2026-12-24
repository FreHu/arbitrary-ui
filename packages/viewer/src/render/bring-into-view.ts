// Scrolls to what a find or a jump shows without taking the field the reader types in off the screen.
import { touchPointer } from '@arbitrary-ui/core/i18n/touch-words';
import { activeElement } from './active-element';
import { takesTyping } from './typing';

/**
 * Brings `el` into view: in the `center`, or by the `nearest` edge of the boxes around it.
 *
 * While the reader types with a finger's keyboard, only those boxes and the page scroll.
 * `scrollIntoView` would also move what shows over the page (the visual viewport, which the keyboard
 * made small), and take the field off it. The field wins over what it found.
 */
export function bringIntoView(el: Element, block: 'center' | 'nearest') {
	const field = activeElement();
	if (!field || !takesTyping(field) || !touchPointer()) {
		el.scrollIntoView({ block, inline: 'nearest' });
		return;
	}
	const middle = (r: DOMRect) => (r.top + r.bottom) / 2;
	/** Says how far to scroll for `el` to sit in `frame`, up and down. */
	const toward = (frame: { top: number; bottom: number }) => {
		const r = el.getBoundingClientRect();
		if (block === 'center') return middle(r) - (frame.top + frame.bottom) / 2;
		if (r.top < frame.top) return r.top - frame.top;
		return r.bottom > frame.bottom
			? Math.min(r.bottom - frame.bottom, r.top - frame.top)
			: 0;
	};
	for (let box = parentOf(el); box; box = parentOf(box)) {
		if (box === document.scrollingElement || !scrolls(box)) continue;
		const frame = box.getBoundingClientRect();
		const r = el.getBoundingClientRect();
		const left =
			r.left < frame.left
				? r.left - frame.left
				: Math.max(0, Math.min(r.right - frame.right, r.left - frame.left));
		box.scrollBy({ top: toward(frame), left, behavior: 'instant' });
	}
	if (block === 'nearest') return;
	// Between the field and the far side of what shows: the field lies over the page, its matches with it.
	const seen = visualViewport;
	let top = seen?.offsetTop ?? 0;
	let bottom = top + (seen?.height ?? innerHeight);
	const taken = (
		field.closest('.au-find-box') ?? field
	).getBoundingClientRect();
	const above = middle(taken) < (top + bottom) / 2;
	const free = above ? bottom - taken.bottom : taken.top - top;
	// Too little left to aim for: the middle of what shows.
	if (free > 40) {
		if (above) top = taken.bottom;
		else bottom = taken.top;
	}
	const was = field.getBoundingClientRect().top;
	scrollBy({ top: toward({ top, bottom }), behavior: 'instant' });
	// A field that scrolls with the page stays where it was.
	const now = field.getBoundingClientRect();
	if (now.top < (seen?.offsetTop ?? 0) || now.top > bottom)
		scrollBy({ top: now.top - was, behavior: 'instant' });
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
