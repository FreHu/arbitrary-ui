import { tick } from 'svelte';
import { inBackground } from './in-background';
import { focusedNear } from './shadow';

/** Where a popup opened from `anchor` goes: under it, from its left edge. */
export function below(anchor: Element): { x: number; y: number } {
	const r = anchor.getBoundingClientRect();
	return { x: r.left, y: r.bottom + 4 };
}

/** Narrower than this, a popup is a sheet along the bottom edge: next to a finger it won't fit. */
const SHEET_BELOW = 640;

/**
 * Places a fixed-position popup at x/y, flipped left or up when it would leave the screen, and
 * closes it on a click outside, the page scrolling (the anchor moves away), resize or blur.
 * Scrolling inside the popup itself doesn't close it. On a phone it is a sheet along the bottom.
 */
export function floating(
	node: HTMLElement,
	o: {
		x: number;
		y: number;
		onclose: () => void;
		/** The button that opened it: a tap there toggles it rather than counting as outside. */
		anchor?: HTMLElement;
		/** What takes the keyboard when it opens: the first element inside matching this selector. */
		focus?: string;
		/**
		 * Opened with the mouse, the popup itself takes the keyboard, not `focus`: a menu of buttons,
		 * whose first would show its focus ring and tooltip for nothing. The arrow keys still walk it.
		 */
		focusOnlyFromKeyboard?: boolean;
	}
) {
	// Where the keyboard was when it opened (a heading's button, the filter's funnel): focus goes
	// back there when it closes, or a keyboard reader starts again from the top of the page.
	const was = focusedNear(node);
	const opener =
		was instanceof HTMLElement && was !== document.body ? was : undefined;
	// The top layer: drawn above every stacking context and scroll box on the page, while its
	// node stays where Svelte put it. No ancestor needs raising to show it.
	node.popover = 'manual';
	node.showPopover();
	if (o.focus) {
		const selector = o.focus;
		const fromKeyboard = !!opener?.matches(':focus-visible');
		inBackground(
			tick().then(() =>
				(o.focusOnlyFromKeyboard && !fromKeyboard
					? node
					: node.querySelector<HTMLElement>(selector)
				)?.focus()
			)
		);
	}
	// The visual viewport: what is on screen, even when the page is zoomed or wider than it.
	const vw = visualViewport?.width ?? innerWidth;
	const vh = visualViewport?.height ?? innerHeight;
	if (vw < SHEET_BELOW) {
		Object.assign(node.style, {
			left: '8px',
			right: '8px',
			bottom: '8px',
			top: 'auto',
			width: 'auto',
			maxWidth: 'none'
		});
	} else {
		const r = node.getBoundingClientRect();
		node.style.left = `${o.x + r.width > vw - 8 ? Math.max(8, o.x - r.width) : o.x}px`;
		node.style.top = `${o.y + r.height > vh - 8 ? Math.max(8, vh - r.height - 8) : o.y}px`;
	}

	const outside = (e: Event) => {
		// A listener on the window sees a pointerdown inside a shadow root retargeted
		// to its host, so `contains(e.target)` would call every in-popup click outside.
		const path = e.composedPath();
		if (!path.includes(node) && !(o.anchor && path.includes(o.anchor)))
			o.onclose();
	};
	const close = () => o.onclose();
	// Esc closes every popup.
	const escape = (e: KeyboardEvent) => {
		if (e.key === 'Escape') o.onclose();
	};
	node.addEventListener('keydown', escape);
	addEventListener('pointerdown', outside, true);
	addEventListener('scroll', outside, true);
	addEventListener('resize', close);
	addEventListener('blur', close);
	return {
		destroy() {
			removeEventListener('pointerdown', outside, true);
			removeEventListener('scroll', outside, true);
			removeEventListener('resize', close);
			removeEventListener('blur', close);
			node.removeEventListener('keydown', escape);
			// Only when focus was in the popup or lost with it: a click elsewhere keeps its own.
			const now = focusedNear(opener ?? node);
			if (
				opener?.isConnected
				&& (!now || now === document.body || node.contains(now))
			)
				opener.focus({ preventScroll: true });
		}
	};
}
