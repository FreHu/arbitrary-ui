import { onEscape } from './floating';
import { shadowOf } from './shadow';

/** Sets how long a pointer rests on an element, and the page rests from scrolling, before its tooltip shows. */
export const DELAY = 300;
/** Moving from one tooltip to the next within this shows the next at once. */
const SKIP_DELAY = 400;
/** A finger held this long shows the tooltip. */
const LONG_PRESS = 500;
const GAP = 6;
/** Selects elements whose list opens below them, where their tooltip goes above. */
const FIELDS = 'select, input, textarea';
const EDGE = 8;

/** Records when the pointer last left a shown tooltip's element: the next one then shows at once. */
let lastLeft = 0;
/** Records when anything on the page last scrolled. */
let scrolledAt = 0;
let watching = false;

/** Adds one listener for every tooltip: while the page scrolls, elements pass under a still pointer. */
function watchScrolling() {
	if (watching) return;
	watching = true;
	const mark = () => (scrolledAt = performance.now());
	addEventListener('scroll', mark, { capture: true, passive: true });
	addEventListener('wheel', mark, { capture: true, passive: true });
}

/**
 * Adds a tooltip that shows on hover, on keyboard focus and on a long press, unlike `title`, which
 * shows on hover alone. Esc hides it. It never takes a click or the pointer: what is under it stays
 * reachable. Drawn in the top layer inside the nearest `.au-root`, so it takes that viewer's
 * theme, and inside a shadow root when the viewer is in one. Screen readers get the text as the
 * element's description. On a wrapper (a label around a select), focus anywhere inside shows it.
 */
export function tooltip(
	el: HTMLElement | SVGElement,
	text: string | undefined
) {
	// An SVG element takes the same events; the DOM types only list them on HTML elements.
	const node = el as HTMLElement;
	let current = text;
	let tip: HTMLDivElement | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	watchScrolling();

	// Not when it only repeats the name (an icon button's label): a screen reader would say it twice.
	function describe() {
		node.removeAttribute('title');
		// Most cells of a table have no tooltip: nothing to describe, nor a name to read for it.
		if (!current) {
			delete node.dataset.tooltip;
			node.removeAttribute('aria-description');
			return;
		}
		// The text where CSS and specs can find it, also when screen readers aren't given it.
		node.dataset.tooltip = current;
		const name =
			node.getAttribute('aria-label') ?? node.textContent?.trim() ?? '';
		if (current !== name) node.setAttribute('aria-description', current);
		else node.removeAttribute('aria-description');
	}

	function place() {
		if (!tip) return;
		const r = node.getBoundingClientRect();
		const t = tip.getBoundingClientRect();
		const vw = visualViewport?.width ?? innerWidth;
		const vh = visualViewport?.height ?? innerHeight;
		const left = Math.min(
			Math.max(EDGE, r.left + r.width / 2 - t.width / 2),
			vw - t.width - EDGE
		);
		const below = r.bottom + GAP;
		const above = r.top - GAP - t.height;
		// A field's list or suggestions open below it, so its tooltip goes above where there's room.
		const field = node.matches(FIELDS) || !!node.querySelector(FIELDS);
		let top = below;
		if (field && above >= EDGE) top = above;
		else if (!field && below + t.height > vh - EDGE)
			top = Math.max(EDGE, above);
		tip.style.left = `${left}px`;
		tip.style.top = `${top}px`;
		// Grows out of the control it explains.
		tip.style.transformOrigin = top === below ? 'top center' : 'bottom center';
	}

	function show() {
		clearTimeout(timer);
		if (!current || tip || !node.isConnected) return;
		tip = document.createElement('div');
		tip.popover = 'manual';
		tip.role = 'tooltip';
		// Its looks are in hooks.css.
		tip.className = 'au-tooltip';
		tip.textContent = current;
		(node.closest('.au-root') ?? shadowOf(node) ?? document.body).append(tip);
		tip.showPopover();
		place();
		addEventListener('keydown', escape, true);
		addEventListener('scroll', scrolled, true);
		addEventListener('resize', hide);
	}

	function hide() {
		clearTimeout(timer);
		if (!tip) return;
		tip.remove();
		tip = undefined;
		removeEventListener('keydown', escape, true);
		removeEventListener('scroll', scrolled, true);
		removeEventListener('resize', hide);
	}

	const later = (f: () => void, ms: number) => {
		clearTimeout(timer);
		timer = setTimeout(f, ms);
	};

	/** Shows once the page has been still for DELAY: no trail of tooltips while it scrolls. */
	function showWhenStill() {
		const since = performance.now() - scrolledAt;
		if (since < DELAY) later(showWhenStill, DELAY - since);
		else show();
	}

	// Esc hides the tooltip and still does what it does there (closes the menu it is in).
	const escape = onEscape(() => hide());

	/** The mouse is over the element: a tooltip the page's scrolling hid comes back when it stops. */
	let hovered = false;
	function scrolled() {
		hide();
		if (hovered) later(showWhenStill, DELAY);
	}

	function onpointerenter(e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		hovered = true;
		if (tip) return;
		const still = performance.now() - scrolledAt >= DELAY;
		later(
			showWhenStill,
			still && Date.now() - lastLeft < SKIP_DELAY ? 0 : DELAY
		);
	}
	function onpointerleave(e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		hovered = false;
		if (tip) lastLeft = Date.now();
		hide();
	}
	function onpointerdown(e: PointerEvent) {
		if (e.pointerType === 'touch') later(show, LONG_PRESS);
		else hide();
	}
	function onpointerup(e: PointerEvent) {
		if (e.pointerType !== 'touch') return;
		// A tap is a tap; after a long press the tooltip stays a moment to be read.
		if (tip) later(hide, 1500);
		else clearTimeout(timer);
	}
	// The keyboard, not a click: a clicked button gets focus too, but no focus ring. A clicked field
	// or select does count (Chrome shows its ring), so it opens above, clear of its list.
	function onfocusin(e: FocusEvent) {
		const t = e.target as Element;
		if (t.matches(':focus-visible')) show();
	}
	function onfocusout(e: FocusEvent) {
		const to = e.relatedTarget as Node | null;
		if (!to || !node.contains(to)) hide();
	}

	/** Listens once there is text to show: a table's cells mostly have none, and a page has thousands. */
	let listening = false;
	function listen() {
		if (listening || !current) return;
		listening = true;
		node.addEventListener('pointerenter', onpointerenter);
		node.addEventListener('pointerleave', onpointerleave);
		node.addEventListener('pointerdown', onpointerdown);
		node.addEventListener('pointerup', onpointerup);
		node.addEventListener('pointercancel', hide);
		node.addEventListener('focusin', onfocusin);
		node.addEventListener('focusout', onfocusout);
	}
	listen();
	describe();

	return {
		update(next: string | undefined) {
			current = next;
			listen();
			describe();
			if (!current) hide();
			else if (tip) {
				tip.textContent = current;
				place();
			}
		},
		destroy() {
			hide();
			if (!listening) return;
			node.removeEventListener('pointerenter', onpointerenter);
			node.removeEventListener('pointerleave', onpointerleave);
			node.removeEventListener('pointerdown', onpointerdown);
			node.removeEventListener('pointerup', onpointerup);
			node.removeEventListener('pointercancel', hide);
			node.removeEventListener('focusin', onfocusin);
			node.removeEventListener('focusout', onfocusout);
		}
	};
}
