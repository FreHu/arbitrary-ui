import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { overlayParent, shadowOf } from './shadow';
import { typingIn } from './typing';

/**
 * Holds the nodes shown over the window and what puts each back, the last on top: a table maximized inside a
 * maximized document.
 */
const shown: { node: HTMLElement; restore: () => void }[] = [];

/** Tells whether anything fills the window now, for a host that has Esc or a size of its own. */
export const anyMaximized = () => shown.length > 0;

/** Puts back all that fills the window, for a host whose window got small again. */
export function restoreAll() {
	for (const { restore } of shown.toReversed()) restore();
}

function noLongerShown(node: HTMLElement) {
	const i = shown.findIndex((s) => s.node === node);
	if (i >= 0) shown.splice(i, 1);
}

/**
 * Finds the background `node` shows on: its own, else the first of its ancestors', across a shadow root's edge,
 * with a color of its own. Undefined when none has one, and the page's own color shows.
 */
function backdropOf(node: HTMLElement): string | undefined {
	let at: Element | null = node;
	while (at) {
		const color = getComputedStyle(at).backgroundColor;
		if (color && color !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(color))
			return color;
		at = at.parentElement ?? shadowOf(at)?.host ?? null;
	}
	return undefined;
}

/** Holds every node that can be maximized, shown or not: the shortcut picks among them. */
// Read by the shortcut when a key is pressed, not state anything shows.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const maximizable = new Set<HTMLElement>();

/** Remembers what the reader last clicked or moved focus to: the view the shortcut means. */
let lastTouched: Element | undefined;
function noteTouched(e: Event) {
	const target = e.composedPath()[0];
	if (target instanceof Element) lastTouched = target;
}
let listening = false;
function listen() {
	if (listening) return;
	listening = true;
	document.addEventListener('pointerdown', noteTouched, true);
	document.addEventListener('focusin', noteTouched, true);
}

/** Tells whether `outer` holds `inner`, across shadow roots' edges. */
function holds(outer: Node, inner: Node): boolean {
	for (let at: Node | null = inner; at;) {
		if (at === outer) return true;
		const up: Node | null = at.parentNode;
		at = up instanceof ShadowRoot ? up.host : up;
	}
	return false;
}

/**
 * Shift+F11 on the window calls `toggle` when `node` is the innermost maximizable view holding
 * what the reader last clicked or focused: a table over its document, a code block over its table.
 */
export function toggleOnShortcut(
	e: KeyboardEvent,
	node: HTMLElement | undefined,
	toggle: () => void
) {
	if (e.key !== 'F11' || !e.shiftKey || e.defaultPrevented || !node) return;
	const at = lastTouched?.isConnected ? lastTouched : undefined;
	if (!at || !holds(node, at)) return;
	for (const other of maximizable)
		if (other !== node && holds(node, other) && holds(other, at)) return;
	e.preventDefault();
	toggle();
}

/** Plays a short fade and grow on `node`, unless the reader asked for less motion. */
function settle(node: HTMLElement, from: Keyframe) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	node.animate([from, { opacity: 1, transform: 'none' }], {
		duration: 400,
		easing: 'cubic-bezier(0.2, 0, 0, 1)'
	});
}

/**
 * Esc on the window puts `node` back when it is the maximized one on top, unless something
 * took the key already (a menu, the search) or it was typed into a field.
 */
export function restoreOnEscape(
	e: KeyboardEvent,
	node: HTMLElement | undefined
) {
	if (e.key !== 'Escape' || e.defaultPrevented || typingIn(e)) return;
	const top = shown.at(-1);
	if (!top || top.node !== node) return;
	e.preventDefault();
	top.restore();
}

/**
 * Shows the node over the whole window while `on`, then puts it back where it was. The node
 * itself moves, so the component keeps its state (sort, filters, open rows). It moves to the
 * body (see overlayParent) because the preview's containers confine fixed positioning: a
 * container query's `container-type` makes its element the box a `position: fixed` child is
 * placed in. One shown later lies over the ones before. `restore` has the component put it back
 * (`update(false)`), as its own button does. A template adds it with the attachment `maximize`.
 */
export function makeMaximizable(
	node: HTMLElement,
	on: boolean,
	restore: () => void
) {
	let marker: Comment | undefined;
	let overlay: HTMLDivElement | undefined;

	function putBack() {
		marker?.replaceWith(node);
		overlay?.remove();
		overlay = marker = undefined;
		noLongerShown(node);
		settle(node, { opacity: 0.6, transform: 'scale(1.01)' });
	}
	maximizable.add(node);
	listen();

	function apply(next: boolean) {
		if (next && !overlay) {
			const parent = overlayParent(node);
			marker = document.createComment('maximized');
			node.before(marker);
			overlay = document.createElement('div');
			// au-root under the preview's own name, so its theme and the file's CSS still reach what it
			// shows (rootScope); au-maximized's looks are in hooks.css.
			overlay.className = 'au-root au-maximized';
			const from = node.closest<HTMLElement>('.au-root')?.dataset.auRoot;
			if (from) overlay.dataset.auRoot = from;
			// The color it sat on, which the body it moves to doesn't have: an embed's box, a host's panel.
			// Painted over the page color instead of replacing it: a card's see-through tint would
			// otherwise leave the overlay see-through too, showing the page's own header through it.
			const backdrop = backdropOf(node);
			if (backdrop)
				overlay.style.backgroundImage = `linear-gradient(${backdrop}, ${backdrop})`;
			overlay.append(node);
			parent.append(overlay);
			shown.push({ node, restore });
			settle(overlay, { opacity: 0, transform: 'scale(0.98)' });
		} else if (!next && overlay) putBack();
	}

	apply(on);
	return {
		update: apply,
		destroy() {
			maximizable.delete(node);
			overlay?.remove();
			marker?.remove();
			noLongerShown(node);
		}
	};
}

/**
 * Makes the node maximizable (makeMaximizable) as an attachment: `{@attach maximize(() => on, () => (on = false))}`.
 * Sets it up once, then shows it over the window or puts it back each time `on` changes.
 */
export function maximize(
	on: () => boolean,
	restore: () => void
): Attachment<HTMLElement> {
	return (node) => {
		const m = untrack(() => makeMaximizable(node, on(), restore));
		$effect.pre(() => m.update(on()));
		return m.destroy;
	};
}
