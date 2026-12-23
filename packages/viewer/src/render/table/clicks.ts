// Tells a click on a table's cell, or a value elsewhere, from what looks like one: a drag that selects text,
// a click with a key held, one on something that takes it for itself (a list that opens, a link).

/** Limits how far (px) the pointer moves between a press and its release for the two to be a click. */
const SLOP = 4;

/** Limits how long (ms) and how far (px) apart two taps are one double-tap. */
const DOUBLE_TAP = 500;
const DOUBLE_TAP_SLOP = 24;

/** Selects what a click in a cell acts on, or what shows there in place of the value's text. */
const ACTS =
	'a, button, input, select, textarea, summary, img, picture, canvas, audio, video, iframe, [role=button]';

/** Selects the arrow that opens a cell's text below: beside the text, which stays a place to click. */
const ARROW = '.au-open-below';
/** Selects it where it shows: the text is cut, or open. */
export const SHOWN_ARROW = `[data-cut] > ${ARROW}, ${ARROW}.au-shown`;

/** Tells whether `target` is, or sits in, something that takes its own click. */
export const hasOwnClick = (target: EventTarget | null) =>
	!!(target as Element | null)?.closest(ACTS);

/** Follows the presses on a table or on values, to say of a `click` whether it is one. */
export class Clicks {
	#touch = false;
	/** Remembers the last tap, and whether the one now follows it as the second of a double-tap. */
	#tap: { x: number; y: number; at: number } | undefined;
	#tappedAgain = false;
	#from: { x: number; y: number } | undefined;
	/** Says the pointer moved between the last press and its release: a drag. */
	#moved = false;

	pointerdown = (e: PointerEvent) => {
		this.#touch = e.pointerType === 'touch';
		const last = this.#tap;
		const tap = { x: e.clientX, y: e.clientY, at: e.timeStamp };
		this.#tappedAgain =
			this.#touch
			&& !!last
			&& tap.at - last.at < DOUBLE_TAP
			&& Math.hypot(tap.x - last.x, tap.y - last.y) < DOUBLE_TAP_SLOP;
		this.#tap = this.#touch ? tap : undefined;
	};

	mousedown = (e: MouseEvent) => {
		this.#moved = false;
		this.#from = { x: e.clientX, y: e.clientY };
	};

	mouseup = (e: MouseEvent) => {
		const from = this.#from;
		if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP)
			this.#moved = true;
	};

	/**
	 * Tells whether the click `e` starts a change of `value`: on nothing that takes it for itself (`acts`).
	 * The second click of two may too: it finds the field a first one opened below the cell closed, and
	 * opens it again. Not on a yes or no, which it would flip back.
	 */
	starts(e: MouseEvent, value: unknown, acts = hasOwnClick(e.target)): boolean {
		// The value's own button (Changeable.svelte).
		if ((e.target as Element).closest('.au-change')) return true;
		if (acts) return false;
		return typeof value === 'boolean' ? this.single(e) : this.#plain(e);
	}

	/** Tells whether `e` is a click by itself: no drag that selected text, no second of two. */
	single(e: MouseEvent): boolean {
		return this.#plain(e) && (this.#touch || e.detail <= 1);
	}

	/** Tells whether `e` is the second click of a double-click, or tap of a double-tap: what the first opened stays. */
	again(e: MouseEvent): boolean {
		return e.detail > 1 || (this.#tappedAgain && e.detail > 0);
	}

	/** Tells whether a click is no drag, and had no key held. */
	#plain(e: MouseEvent): boolean {
		return !this.#moved && !held(e);
	}
}

const held = (e: MouseEvent) =>
	e.shiftKey || e.ctrlKey || e.altKey || e.metaKey;
