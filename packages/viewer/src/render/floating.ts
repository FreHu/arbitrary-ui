import { tick, untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { touchPointer } from '@arbitrary-ui/core/i18n/touch-words';
import { inBackground } from './in-background';
import { focusLost, keyboardAt } from './shadow';
import { focusQuietly } from './quiet-focus';
import { composing, takesTyping } from './typing';
import {
	coveredAtFoot,
	onVisibleChange,
	onWindowResize,
	visiblePart
} from './viewport';

/** Returns a keydown listener that calls `f` on Esc, unless an input method takes it. */
export const onEscape = (f: () => void) => (e: KeyboardEvent) => {
	if (e.key === 'Escape' && !composing(e)) f();
};

/** Finds where a popup opened from `anchor` goes: under it, from its left edge. */
export function below(anchor: Element): { x: number; y: number } {
	const r = anchor.getBoundingClientRect();
	return { x: r.left, y: r.bottom + 4 };
}

/** Narrower than this, a popup is a sheet along the bottom edge: next to a finger it won't fit. */
const SHEET_BELOW = 640;

/** Remembers whether the reader last pressed a key or a pointer: what opened a popup. */
let keyLast = true;
if (typeof document !== 'undefined') {
	document.addEventListener('keydown', () => (keyLast = true), true);
	document.addEventListener('pointerdown', () => (keyLast = false), true);
}

/** Tells whether the last input was a key, not a pointer; before any, the focus ring decides. */
const lastInputWasKey = () => keyLast;

/** Says where a popup opens, what closes it and what takes the keyboard. */
export interface FloatingOptions {
	x: number;
	y: number;
	onclose: () => void;
	/** Centers it on x, under what opened it, rather than starting at x; kept on the screen. */
	centered?: boolean;
	/** Holds the button that opened it: a tap there toggles it rather than counting as outside. */
	anchor?: HTMLElement;
	/** Selects what takes the keyboard when it opens: the first element inside matching this selector. */
	focus?: string;
	/**
	 * Opened with the mouse, the popup itself takes the keyboard, not `focus`: a menu of buttons,
	 * whose first would show its focus ring and tooltip for nothing. The arrow keys still walk it.
	 */
	focusOnlyFromKeyboard?: boolean;
	/** The popup itself takes the keyboard, however it was opened. */
	focusItself?: boolean;
	/**
	 * Closes it for a press outside or a scroll away, which don't say to drop what was typed in it as
	 * Esc does; unset, onclose.
	 */
	onleave?: () => void;
}

/** Matches what a popup holds when the reader writes or picks something in it. */
const FIELD =
	'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * Opens a popup (openFloating) as an attachment: `{@attach floating(() => ({ x, y, onclose }))}`.
 * Reads its options once, when it opens: a change to them later doesn't move or reopen it.
 */
export function floating(
	options: () => FloatingOptions
): Attachment<HTMLElement> {
	return (node) => untrack(() => openFloating(node, options()).destroy);
}

/**
 * Places a fixed-position popup at x/y, flipped left or up when it would leave the screen, and
 * closes it on a click outside, the page scrolling (the anchor moves away), the window changing
 * size or blur. Scrolling inside the popup itself doesn't close it. On a phone it is a sheet along
 * the bottom. It stays within what shows, above an on-screen keyboard, whose coming up closes
 * nothing. One with a field stays through a turn of the screen, a resize and a switch to another
 * window, placed again: what the reader is writing mustn't go with them. A template opens it with
 * the attachment `floating`.
 */
export function openFloating(node: HTMLElement, o: FloatingOptions) {
	// Where the keyboard was when it opened (a heading's button, the filter's funnel): focus goes
	// back there when it closes, or a keyboard reader starts again from the top of the page.
	const opener = keyboardAt(node);
	// The top layer: drawn above every stacking context and scroll box on the page, while its
	// node stays where Svelte put it. No ancestor needs raising to show it.
	node.popover = 'manual';
	node.showPopover();
	if (o.focus) {
		const selector = o.focus;
		// The ring alone can mislead: focus a key put on a table stays when a click lands inside it.
		const fromKeyboard =
			lastInputWasKey() && !!opener?.matches(':focus-visible');
		inBackground(
			tick().then(() => {
				const to =
					o.focusItself || (o.focusOnlyFromKeyboard && !fromKeyboard)
						? node
						: node.querySelector<HTMLElement>(selector);
				if (to) focusQuietly(to);
			})
		);
	}
	// Where it opened from its anchor's corner: it follows the anchor when the page is laid out anew.
	const from = o.anchor?.getBoundingClientRect();
	const at = () => {
		const now = o.anchor?.isConnected && o.anchor.getBoundingClientRect();
		return now && from
			? { x: o.x + now.left - from.left, y: o.y + now.top - from.top }
			: o;
	};
	// Anew each time: the window may have turned, and what shows changes as the keyboard comes up.
	const place = () => {
		// What is on screen, even when the page is zoomed or wider than it.
		const { left: start, top, width, height } = visiblePart();
		const end = start + width;
		const sheet = width < SHEET_BELOW;
		const { x, y } = at();
		// A sheet runs to the edges of what is on screen, rounded only where it meets the page above it.
		Object.assign(node.style, {
			left: sheet ? `${start}px` : '',
			right: sheet
				? `${Math.max(0, document.documentElement.clientWidth - end)}px`
				: '',
			top: sheet ? 'auto' : '',
			bottom: '',
			width: sheet ? 'auto' : '',
			maxWidth: sheet ? 'none' : '',
			borderBottomLeftRadius: sheet ? '0' : '',
			borderBottomRightRadius: sheet ? '0' : '',
			// Its own height first: then less, scrolling, where it is taller than what shows.
			maxHeight: '',
			overflowY: ''
		});
		let r = node.getBoundingClientRect();
		if (!sheet) {
			const flipped = x + r.width > end - 8 ? x - r.width : x;
			const left = o.centered ? x - r.width / 2 : flipped;
			node.style.left = `${Math.max(start + 8, Math.min(left, end - r.width - 8))}px`;
		}
		// The room it has: 8px off the window's edges, a sheet's only above it.
		const room = height - (sheet ? 8 : 16);
		if (r.height > room) {
			node.style.maxHeight = `${room}px`;
			node.style.overflowY = 'auto';
		}
		r = node.getBoundingClientRect();
		if (sheet) node.style.bottom = `${coveredAtFoot()}px`;
		else
			node.style.top = `${y + r.height > top + height - 8 ? Math.max(top + 8, top + height - r.height - 8) : Math.max(top, y)}px`;
	};
	place();
	// Whether the reader types in it with a finger: the keyboard is then up, or coming.
	const typing = () => {
		const at = keyboardAt(node);
		return !!at && node.contains(at) && takesTyping(at) && touchPointer();
	};

	const leave = () => (o.onleave ?? o.onclose)();
	const outside = (e: Event) => {
		// A listener on the window sees a pointerdown inside a shadow root retargeted
		// to its host, so `contains(e.target)` would call every in-popup click outside.
		const path = e.composedPath();
		if (!path.includes(node) && !(o.anchor && path.includes(o.anchor))) leave();
	};
	// A phone scrolls the page to show the field its keyboard is for. A reader's own scroll starts
	// with a press outside, which closes it.
	const scrolled = (e: Event) => {
		if (!typing()) outside(e);
	};
	// A popup with a field stays, placed again where the window is another size.
	const resized = () => {
		if (node.querySelector(FIELD)) place();
		else o.onclose();
	};
	const blurred = () => {
		if (!node.querySelector(FIELD)) o.onclose();
	};
	// Esc closes every popup.
	const escape = onEscape(o.onclose);
	node.addEventListener('keydown', escape);
	addEventListener('pointerdown', outside, true);
	addEventListener('scroll', scrolled, true);
	const stopResize = onWindowResize(resized);
	const stopFollowing = onVisibleChange(place);
	addEventListener('blur', blurred);
	return {
		destroy() {
			removeEventListener('pointerdown', outside, true);
			removeEventListener('scroll', scrolled, true);
			stopResize();
			stopFollowing();
			removeEventListener('blur', blurred);
			node.removeEventListener('keydown', escape);
			// Only when focus was in the popup or lost with it: a click elsewhere keeps its own.
			if (opener?.isConnected && focusLost(opener, node))
				focusQuietly(opener, { preventScroll: true });
		}
	};
}
