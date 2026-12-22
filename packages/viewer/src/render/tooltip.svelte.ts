import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { onEscape } from './floating';
import { focusedQuietly } from './quiet-focus';
import { shadowOf } from './shadow';

/** Sets how long a pointer rests on an element, and the page rests from scrolling, before its tooltip shows. */
export const DELAY = 300;
/** Moving from one tooltip to the next within this shows the next at once. */
const SKIP_DELAY = 400;
/** A finger held this long shows the tooltip. */
const LONG_PRESS = 500;
/** A finger that moves further than this (px) pans or scrolls: no tap, no long press. */
const SLOP = 10;
/** Selects what a tap acts on: there a tap does that, and a long press shows the tooltip. */
const ACTS =
	'a[href], button, input, select, textarea, summary, label, [role=button], [role=link], [role=menuitem], [role=tab], [role=option], [role=checkbox], [role=switch], [role=slider]';
const GAP = 6;
/** Selects elements whose list opens below them, where their tooltip goes above. */
const FIELDS = 'select, input, textarea';
const EDGE = 8;

/** Records when the pointer last left a shown tooltip's element: the next one then shows at once. */
let lastLeft = 0;
/** Records when anything on the page last scrolled. */
let scrolledAt = 0;
let watching = false;

/** Holds, per element with a tooltip, the way to show other words there at once (sayAt). */
const says = new WeakMap<Element, (text: string) => void>();

/**
 * Shows `text` at `el` at once, as its tooltip shows: an answer to what the reader just did there. It goes as a
 * tooltip does, when the pointer leaves or a press starts. Only on an element that has the tooltip attachment.
 */
export const sayAt = (el: Element, text: string) => says.get(el)?.(text);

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
 * shows on hover alone. On something a tap does nothing else to (a badge, a value), a tap shows it
 * too; the next touch anywhere hides it. Esc hides it. It never takes a click or the pointer: what is under it stays
 * reachable. Drawn in the top layer inside the nearest `.au-root`, so it takes that viewer's
 * theme, and inside a shadow root when the viewer is in one. Screen readers get the text as the
 * element's description. On a wrapper (a label around a select), focus anywhere inside shows it.
 * A template adds it with the attachment `tooltip`.
 */
export function addTooltip(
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
		addEventListener('pointerdown', elsewhere, true);
	}

	function hide() {
		clearTimeout(timer);
		if (!tip) return;
		tip.remove();
		tip = undefined;
		removeEventListener('keydown', escape, true);
		removeEventListener('scroll', scrolled, true);
		removeEventListener('resize', hide);
		removeEventListener('pointerdown', elsewhere, true);
	}

	says.set(node, (words) => {
		hide();
		const own = current;
		current = words;
		show();
		current = own;
		if (!tip) return;
		// Said, not only described: the reader hears it without moving to it.
		tip.role = 'status';
		node.addEventListener('pointerleave', hide, { once: true });
		node.addEventListener('pointerdown', hide, { once: true });
	});

	/** Hides the tooltip when a press starts outside its element; one on it is the element's to judge. */
	function elsewhere(e: PointerEvent) {
		if (!e.composedPath().includes(node)) hide();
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
	/** Holds the finger pressing on the element, from its touch until it lifts. */
	let press:
		| {
				id: number;
				x: number;
				y: number;
				at: number;
				acts: boolean;
				shown: boolean;
		  }
		| undefined;
	function onpointerdown(e: PointerEvent) {
		if (e.pointerType !== 'touch') return hide();
		press = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			at: performance.now(),
			acts: !!(e.target as Element).closest(ACTS),
			shown: !!tip
		};
		later(show, LONG_PRESS);
		// On the page, not the element: a view that pans takes the finger's later events for itself.
		addEventListener('pointermove', moved, true);
		addEventListener('pointerup', lifted, true);
		addEventListener('pointercancel', cancelled, true);
	}
	function release() {
		press = undefined;
		removeEventListener('pointermove', moved, true);
		removeEventListener('pointerup', lifted, true);
		removeEventListener('pointercancel', cancelled, true);
	}
	/** Tells whether the finger went further than a tap from where it came down. */
	const strayed = (e: PointerEvent, p: { x: number; y: number }) =>
		Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP;
	function moved(e: PointerEvent) {
		if (e.pointerId !== press?.id || !strayed(e, press)) return;
		// Panning or scrolling, not pressing.
		release();
		hide();
	}
	function cancelled(e: PointerEvent) {
		if (e.pointerId !== press?.id) return;
		release();
		hide();
	}
	function lifted(e: PointerEvent) {
		const p = press;
		if (e.pointerId !== p?.id) return;
		release();
		if (strayed(e, p)) return hide();
		const tap = performance.now() - p.at < LONG_PRESS;
		// After a long press the tooltip stays a moment to be read.
		if (!tap) return void (tip && later(hide, 1500));
		clearTimeout(timer);
		// A tap on what acts does that; elsewhere it shows the tooltip, or hides the one it showed.
		if (p.shown || p.acts) hide();
		else show();
	}
	// The keyboard, not a click: a clicked button gets focus too, but no focus ring. A clicked field
	// or select does count (Chrome shows its ring), so it opens above, clear of its list.
	function onfocusin(e: FocusEvent) {
		const t = e.target as Element;
		if (!focusedQuietly(t) && t.matches(':focus-visible')) show();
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
			release();
			if (!listening) return;
			node.removeEventListener('pointerenter', onpointerenter);
			node.removeEventListener('pointerleave', onpointerleave);
			node.removeEventListener('pointerdown', onpointerdown);
			node.removeEventListener('focusin', onfocusin);
			node.removeEventListener('focusout', onfocusout);
		}
	};
}

/**
 * Adds a tooltip (addTooltip) as an attachment: `{@attach tooltip(() => text)}`. Sets it up once and
 * shows each new text in place, so a tooltip already shown stays up with the new text.
 */
export function tooltip(
	text: () => string | undefined
): Attachment<HTMLElement | SVGElement> {
	return (el) => {
		let shown = untrack(text);
		const tip = untrack(() => addTooltip(el, shown));
		$effect.pre(() => {
			const next = text();
			if (next === shown) return;
			shown = next;
			tip.update(next);
		});
		return tip.destroy;
	};
}
