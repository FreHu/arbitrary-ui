import { tick, untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { touchPointer } from '@arbitrary-ui/core/i18n/touch-words';
import { inBackground } from './in-background';
import {
	placeBeside,
	popupPlace,
	widestBeside,
	type Anchor,
	type Spot
} from './popup-place';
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

/** Finds where a split button's menu goes: under it, their right edges in line, `arrow` being its right half. */
export function belowEnd(arrow: Element) {
	const r = arrow.getBoundingClientRect();
	return { x: r.right, y: r.bottom + 4, align: 'end' as const };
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
	/**
	 * Says which part of it goes at x: its left edge (the default), its middle, under what opened it, or
	 * its right edge. Kept on the screen all the same.
	 */
	align?: 'start' | 'center' | 'end';
	/** Holds the button that opened it: a tap there toggles it rather than counting as outside. */
	anchor?: HTMLElement;
	/**
	 * Opens it at the side of `anchor`, touching it, its middle at `y`: for a list that shows while the
	 * mouse is on the anchor, which has to reach it. `x` counts for nothing. In a narrow window it is a
	 * sheet only on a touch screen.
	 */
	beside?: 'middle' | 'top';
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
 * the bottom. How wide it is, its CSS says: a width in its style attribute is dropped here. It
 * stays within what shows, above an on-screen keyboard, whose coming up closes nothing. One with a
 * field stays through a turn of the screen, a resize and a switch to another window, placed again:
 * what the reader is writing mustn't go with them. A template opens it with the attachment
 * `floating`.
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
		const beside = o.anchor?.isConnected ? o.beside : undefined;
		const sheet = width < SHEET_BELOW && !(beside && !touchPointer());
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
		if (sheet) {
			// The room it has: 8px off the window's edge above it.
			const room = height - 8;
			if (node.getBoundingClientRect().height > room) {
				node.style.maxHeight = `${room}px`;
				node.style.overflowY = 'auto';
			}
			node.style.bottom = `${coveredAtFoot()}px`;
			return;
		}
		const { x, y } = at();
		const room = { left: start, top, width, height };
		let spot: Omit<Spot, 'side'>;
		if (beside) {
			const box = o.anchor!.getBoundingClientRect();
			// Before it is measured: narrower, its lines wrap and it is taller.
			node.style.maxWidth = `${widestBeside(box, room)}px`;
			spot = placeBeside(
				node.getBoundingClientRect(),
				box,
				room,
				beside === 'middle' ? y : undefined
			);
		} else
			spot = popupPlace(
				node.getBoundingClientRect(),
				{ left: x, top: y, right: x, bottom: y },
				room,
				{ over: true, align: o.align }
			);
		Object.assign(node.style, {
			left: `${spot.left}px`,
			top: `${spot.top}px`,
			maxHeight: spot.maxHeight === undefined ? '' : `${spot.maxHeight}px`,
			overflowY: spot.maxHeight === undefined ? '' : 'auto'
		});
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

/** Says what a field's list, or what is said of the field, is placed by. */
export interface FollowOptions {
	/** Finds what it goes below or above, as the page is now. */
	anchor: () => Anchor;
	/** Lines it up with the anchor's end rather than its start. */
	end?: boolean;
	/**
	 * Closes the list: its field has left the view, scrolled out of the window or of a pane. Unset, it hides until
	 * the field is back.
	 */
	onleave?: () => void;
}

/**
 * Shows `list` in the top layer at `field`: below it, or above where there is more room, never over
 * it (popupPlace), within what shows above a phone's keyboard. It stays at the field however the
 * page, a pane or a table scrolls; call `place` as what it lists changes, which keeps its side.
 */
export function followField(
	list: HTMLElement,
	field: HTMLElement,
	o: FollowOptions
) {
	let side: Spot['side'] | undefined;
	/** Marks the field out of view, and the list hidden for it. */
	let away = false;
	list.popover = 'manual';
	const place = (moved = false) => {
		if (away) return;
		if (!list.matches(':popover-open')) list.showPopover();
		// Measured at its own height, up to what its style allows; where it is scrolled to stays.
		const scrolled = list.scrollTop;
		list.style.maxHeight = '';
		const spot = popupPlace(
			list.getBoundingClientRect(),
			o.anchor(),
			visiblePart(),
			{ align: o.end ? 'end' : 'start', gap: 2, side, moved }
		);
		side = spot.side;
		Object.assign(list.style, {
			left: `${spot.left}px`,
			top: `${spot.top}px`,
			maxHeight: spot.maxHeight === undefined ? '' : `${spot.maxHeight}px`
		});
		list.scrollTop = scrolled;
	};
	place();

	// Looked at each frame: that sees every scroll, inside a shadow root too, a keyboard coming up and
	// a layout changing around the field.
	const look = () => {
		const box = field.getBoundingClientRect();
		const seen = visiblePart();
		return {
			// Where the field and the window's part on screen are: changed, the page scrolled.
			moved: `${box.top} ${seen.left} ${seen.top} ${seen.width} ${seen.height}`,
			// And how it lies: changed, only the list's own place does.
			shaped: `${box.left} ${box.width} ${box.height}`
		};
	};
	let last = look();
	let frame = requestAnimationFrame(function watch() {
		frame = requestAnimationFrame(watch);
		const now = look();
		const moved = now.moved !== last.moved;
		if (moved || now.shaped !== last.shaped) {
			last = now;
			place(moved);
		}
	});
	// Sees it through every box that scrolls around it.
	const leaving = new IntersectionObserver((seen) => {
		const out = !seen.at(-1)!.isIntersecting;
		if (out && o.onleave) o.onleave();
		else if (out !== away) {
			away = out;
			if (away) list.hidePopover();
			else place(true);
		}
	});
	leaving.observe(field);

	return {
		place: () => place(),
		destroy() {
			cancelAnimationFrame(frame);
			leaving.disconnect();
		}
	};
}
