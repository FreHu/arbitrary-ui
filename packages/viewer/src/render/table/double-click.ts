// Tells a double-click on a table's cell from what looks like one: a drag that starts with two quick
// presses, a double tap, a click with a key held. And from one whose first click already did something:
// opened a list, followed a link.

/** Limits how far (px) the pointer moves between a press and its release for the two to be a click. */
const SLOP = 4;

/** Selects what a click in a cell acts on, or what shows there in place of the value's text. */
const ACTS =
	'a, button, input, select, textarea, summary, img, picture, canvas, audio, video, iframe, [role=button]';

/** Tells whether the cell holds something of its own to click, or media: its value isn't text to change there. */
export const holdsControl = (cell: Element) => !!cell.querySelector(ACTS);

/** Follows the presses on a table, to say of its `dblclick` whether it is one. */
export class DoubleClicks {
	#touch = false;
	#from: { x: number; y: number } | undefined;
	/** Says a press of the pair moved, or had a key held. */
	#other = false;

	pointerdown = (e: PointerEvent) => {
		this.#touch = e.pointerType === 'touch';
	};

	mousedown = (e: MouseEvent) => {
		// The browser counts the presses: 1 starts anew.
		if (e.detail <= 1) this.#other = false;
		if (e.button !== 0 || held(e)) this.#other = true;
		this.#from = { x: e.clientX, y: e.clientY };
	};

	mouseup = (e: MouseEvent) => {
		const from = this.#from;
		if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP)
			this.#other = true;
	};

	/** Tells whether `e`, a `dblclick`, came from two plain clicks of a mouse. */
	is(e: MouseEvent): boolean {
		return e.button === 0 && !this.#touch && !this.#other && !held(e);
	}
}

const held = (e: MouseEvent) =>
	e.shiftKey || e.ctrlKey || e.altKey || e.metaKey;
