import { overlayParent, shadowOf } from './shadow';

/** Holds the nodes shown over the window, the last on top: a table maximized inside a maximized document. */
const shown: HTMLElement[] = [];

/**
 * Finds the background `node` shows on: its own, else the first of its ancestors', across a shadow root's edge,
 * with a colour of its own. Undefined when none has one, and the page's own colour shows.
 */
function backdropOf(node: HTMLElement): string | undefined {
	let at: Element | null = node;
	while (at) {
		const colour = getComputedStyle(at).backgroundColor;
		if (colour && colour !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(colour))
			return colour;
		at = at.parentElement ?? shadowOf(at)?.host ?? null;
	}
	return undefined;
}

/** Tells whether `node` is the one on top, which Esc restores first. */
const onTop = (node: HTMLElement | undefined) =>
	!!node && shown.at(-1) === node;

/**
 * Esc on the window calls `restore` when `node` is the maximized one on top, unless something
 * took the key already (a menu, the search) or it was typed into a field.
 */
export function restoreOnEscape(
	e: KeyboardEvent,
	node: HTMLElement | undefined,
	restore: () => void
) {
	if (e.key !== 'Escape' || e.defaultPrevented || !onTop(node)) return;
	if ((e.target as Element).closest?.('input, select, textarea')) return;
	e.preventDefault();
	restore();
}

/**
 * Shows the node over the whole window while `on`, then puts it back where it was. The node
 * itself moves, so the component keeps its state (sort, filters, open rows). It moves to the
 * body (see overlayParent) because the preview's containers confine fixed positioning: a
 * container query's `container-type` makes its element the box a `position: fixed` child is
 * placed in. One shown later lies over the ones before.
 */
export function maximize(node: HTMLElement, on: boolean) {
	let marker: Comment | undefined;
	let overlay: HTMLDivElement | undefined;

	function restore() {
		marker?.replaceWith(node);
		overlay?.remove();
		overlay = marker = undefined;
		const i = shown.indexOf(node);
		if (i >= 0) shown.splice(i, 1);
	}

	function apply(next: boolean) {
		if (next && !overlay) {
			const parent = overlayParent(node);
			marker = document.createComment('maximized');
			node.before(marker);
			overlay = document.createElement('div');
			// au-root, so the user's custom CSS still reaches what it shows; au-maximized's looks
			// are in hooks.css.
			overlay.className = 'au-root au-maximized';
			// The colour it sat on, which the body it moves to doesn't have: an embed's box, a host's panel.
			// Painted over the page colour instead of replacing it: a card's see-through tint would
			// otherwise leave the overlay see-through too, showing the page's own header through it.
			const backdrop = backdropOf(node);
			if (backdrop)
				overlay.style.backgroundImage = `linear-gradient(${backdrop}, ${backdrop})`;
			overlay.append(node);
			parent.append(overlay);
			shown.push(node);
		} else if (!next && overlay) restore();
	}

	apply(on);
	return {
		update: apply,
		destroy() {
			overlay?.remove();
			marker?.remove();
			const i = shown.indexOf(node);
			if (i >= 0) shown.splice(i, 1);
		}
	};
}
