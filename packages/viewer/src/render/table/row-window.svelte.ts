// Draws only the lines of an unpaged table (`pager: none`) that are on screen, with room above and
// below for the rest, so a file list scrolls through thousands of rows without drawing them all.

/**
 * Limits how many lines of an unpaged table print. Paper needs them all drawn at once: 1,000 take about
 * two seconds, 100,000 hang the page for minutes.
 */
export const PRINTED_LINES = 1000;
/** Sets how many lines are drawn past each edge of the screen: a quick scroll shows rows, not a gap. */
const OVERSCAN = 20;
/** Holds the height a row is taken to have before one is measured, in px. */
const FIRST_GUESS = 32;

/** Finds the element an element sits in, crossing out of a shadow root to its host. */
const parentOf = (el: Element): Element | null =>
	el.parentElement
	?? ((el.getRootNode() as ShadowRoot | Document) instanceof ShadowRoot
		? (el.getRootNode() as ShadowRoot).host
		: null);

/** Tells whether an element clips what it holds vertically: a scrolling box, or one that hides overflow. */
const clipsY = (el: Element) => getComputedStyle(el).overflowY !== 'visible';

/** Finds the part of the screen `el` can show: the window, cut by every box around it that clips. */
function clipOf(el: Element): { top: number; bottom: number } {
	let top = 0;
	let bottom = innerHeight;
	for (let p = parentOf(el); p; p = parentOf(p)) {
		if (!clipsY(p) || p === document.documentElement) continue;
		const r = p.getBoundingClientRect();
		top = Math.max(top, r.top);
		bottom = Math.min(bottom, r.bottom);
	}
	return { top, bottom: Math.max(top, bottom) };
}

/** Finds the box that scrolls `el` up and down: the nearest that can, else the page. */
function scrollerOf(el: Element): Element {
	for (let p = parentOf(el); p; p = parentOf(p)) {
		const y = getComputedStyle(p).overflowY;
		if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight)
			return p;
	}
	return document.scrollingElement ?? document.documentElement;
}

/**
 * Holds which lines of an unpaged table are drawn: those on screen and a margin around them. Rows
 * are taken to be one height, measured from those drawn; a taller one (a cell opened) moves what
 * follows down a little, which the next scroll puts right.
 */
export class RowWindow {
	/** Holds the first line drawn. */
	start = $state(0);
	/** Holds the line after the last drawn. */
	end = $state(OVERSCAN * 2);
	/** Holds the height a row is taken to have, in px. */
	rowHeight = $state(FIRST_GUESS);
	#count: () => number;
	#body?: HTMLElement;
	#frame = 0;

	/** Makes a window over `count()` lines. */
	constructor(count: () => number) {
		this.#count = count;
	}

	/** Lists the lines drawn, of every line. */
	slice<T>(lines: readonly T[]): T[] {
		return lines.slice(this.start, this.end);
	}

	/** Gives the room the lines above the window take, in px. */
	get before() {
		return this.start * this.rowHeight;
	}

	/** Gives the room the lines below the window take, in px. */
	get after() {
		return Math.max(0, this.#count() - this.end) * this.rowHeight;
	}

	/** Says how many lines a screen holds: how far PageDown moves. */
	get perScreen() {
		if (!this.#body) return OVERSCAN;
		const { top, bottom } = clipOf(this.#body);
		return Math.max(1, Math.floor((bottom - top) / this.rowHeight));
	}

	/**
	 * Follows the table's body `body` as any box around it scrolls or the window resizes, once a
	 * frame. Returns what stops it.
	 */
	attach(body: HTMLElement): () => void {
		this.#body = body;
		const later = () => {
			if (this.#frame) return;
			this.#frame = requestAnimationFrame(() => {
				this.#frame = 0;
				this.update();
			});
		};
		// Any scroll: the box that moves the table may be the table's own, a pane's, or the page.
		addEventListener('scroll', later, { capture: true, passive: true });
		addEventListener('resize', later);
		this.update();
		return () => {
			removeEventListener('scroll', later, { capture: true });
			removeEventListener('resize', later);
			cancelAnimationFrame(this.#frame);
			this.#frame = 0;
			this.#body = undefined;
		};
	}

	/** Works out which lines are on screen, from where the body sits against what clips it. */
	update() {
		const body = this.#body;
		if (!body) return;
		this.#measure(body);
		const { top, bottom } = clipOf(body);
		const at = body.getBoundingClientRect().top;
		const h = this.rowHeight;
		const n = this.#count();
		const first = Math.min(
			Math.max(0, Math.floor((top - at) / h) - OVERSCAN),
			Math.max(0, n - 1)
		);
		const last = Math.min(n, Math.ceil((bottom - at) / h) + OVERSCAN);
		if (first !== this.start) this.start = first;
		const end = Math.max(last, first);
		if (end !== this.end) this.end = end;
	}

	/** Scrolls line `line` into view, as little as it takes, and draws it now: one the keys or a search went to. */
	show(line: number) {
		const body = this.#body;
		if (!body) return;
		const { top, bottom } = clipOf(body);
		const y = body.getBoundingClientRect().top + line * this.rowHeight;
		const scroller = scrollerOf(body);
		if (y < top) scroller.scrollTop -= top - y;
		else if (y + this.rowHeight > bottom)
			scroller.scrollTop += y + this.rowHeight - bottom;
		this.update();
	}

	/** Takes the lines' height from those drawn, when it differs from the one assumed by a pixel or more. */
	#measure(body: HTMLElement) {
		const rows = body.querySelectorAll<HTMLElement>(
			':scope > tr:not(.au-spacer)'
		);
		// A line may take several rows: its own, its details under it, a value opened below.
		const lines = body.querySelectorAll(
			':scope > :is(tr.au-row, tr.au-group)'
		).length;
		if (!lines) return;
		let sum = 0;
		for (const r of rows) sum += r.getBoundingClientRect().height;
		const h = sum / lines;
		if (h > 0 && Math.abs(h - this.rowHeight) >= 1) this.rowHeight = h;
	}
}
