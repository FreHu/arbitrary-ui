// Tells a double-click on a table's cell from what looks like one: a drag that starts with two quick
// presses, a double tap, a click with a key held. And from one whose first click already did something:
// opened a list, followed a link.

/** Limits how far (px) the pointer moves between a press and its release for the two to be a click. */
const SLOP = 4;

/** Selects what a click in a cell acts on, or what shows there in place of the value's text. */
const ACTS =
	'a, button, input, select, textarea, summary, img, picture, canvas, audio, video, iframe, [role=button]';

/** Selects the arrow that opens a cell's text below: beside the text, which stays a place to click. */
const ARROW = '.au-open-below';
/** Selects it where it shows: the text is cut, or open. */
export const SHOWN_ARROW = `[data-cut] > ${ARROW}, ${ARROW}.au-shown`;

/** Tells whether the cell holds something of its own to click, or media: its value isn't text to change there. */
export const holdsControl = (cell: Element) =>
	[...cell.querySelectorAll(ACTS)].some((el) => !el.closest(ARROW));

/** Tells whether `target` is, or sits in, something that takes its own click. */
export const hasOwnClick = (target: EventTarget | null) =>
	!!(target as Element | null)?.closest(ACTS);

/** Follows the presses on a table, to say of its `dblclick` whether it is one. */
export class DoubleClicks {
	#touch = false;
	#from: { x: number; y: number } | undefined;
	/** Says a press of the pair moved, or had a key held. */
	#other = false;
	/** Says the pointer moved between the last press and its release: a drag. */
	#moved = false;

	pointerdown = (e: PointerEvent) => {
		this.#touch = e.pointerType === 'touch';
	};

	mousedown = (e: MouseEvent) => {
		// The browser counts the presses: 1 starts anew.
		if (e.detail <= 1) this.#other = false;
		if (e.button !== 0 || held(e)) this.#other = true;
		this.#moved = false;
		this.#from = { x: e.clientX, y: e.clientY };
	};

	mouseup = (e: MouseEvent) => {
		const from = this.#from;
		if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP)
			this.#other = this.#moved = true;
	};

	/** Says the last press was a finger's. */
	get touch() {
		return this.#touch;
	}

	/**
	 * Tells whether `e`, a click or a double-click, starts a change of `value`, which `el` shows: with Edit
	 * values `on` a click, else a double-click, on nothing that takes it for itself (`acts`). A yes or no
	 * has nothing to type, and flips only on the click.
	 */
	starts(
		e: MouseEvent,
		on: boolean,
		value: unknown,
		el?: Element,
		acts = hasOwnClick(e.target)
	): boolean {
		// The value's own button (Changeable.svelte).
		if (on && (e.target as Element).closest('.au-change'))
			return e.type === 'click';
		if (acts) return false;
		// The second click of two finds the field a first one opened below the cell closed, and opens it again.
		if (on)
			return (
				e.type === 'click'
				&& (typeof value === 'boolean' ? this.single(e) : this.#plain(e))
			);
		return (
			e.type === 'dblclick'
			&& this.is(e)
			&& typeof value !== 'boolean'
			&& !(el && holdsControl(el))
		);
	}

	/** Tells whether `e`, a `click`, is one by itself: no drag that selected text, no second of two. */
	single(e: MouseEvent): boolean {
		return this.#plain(e) && (this.#touch || e.detail <= 1);
	}

	/** Tells whether a click is no drag, and had no key held. */
	#plain(e: MouseEvent): boolean {
		return !this.#moved && !held(e);
	}

	/** Tells whether `e`, a `dblclick`, came from two plain clicks of a mouse. */
	is(e: MouseEvent): boolean {
		return e.button === 0 && !this.#touch && !this.#other && !held(e);
	}
}

const held = (e: MouseEvent) =>
	e.shiftKey || e.ctrlKey || e.altKey || e.metaKey;
