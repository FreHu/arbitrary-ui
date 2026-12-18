// Moves and scales a drawing inside a pane, as a whole: fits it, drags it, zooms at a point, and
// brings a part of it into view. The structure view and a diagram too wide for its column share it.

/** Smaller than this, a drawing's text can't be read: fitting stops there. */
export const MIN_FIT = 0.6;
/** Keeps this much room between the drawing and the pane's edge when it fits. */
const PAD = 16;

/** Holds where the drawing starts in its pane, its scale applied. */
export type Start = { dx: number; dy: number };

export class PanZoom {
	scale = $state(1);
	dx = $state(PAD);
	dy = $state(PAD);
	/** Holds the pane's size: bind its `clientWidth` and `clientHeight` here. */
	paneWidth = $state(0);
	paneHeight = $state(0);
	/** Holds the element the drawing is moved in. */
	pane = $state<HTMLElement>();
	/** Marks that the reader moved the drawing (panned, zoomed, or brought a part into view): it stays put then. */
	moved = false;
	#drag: { x: number; y: number } | undefined;
	readonly #size: () => { width: number; height: number };
	readonly #start: (scale: number, pane: DOMRect) => Start;

	/**
	 * Takes the drawing's size at scale 1, and where it starts when it doesn't fit at a size that
	 * can be read: from its top left unless `start` says otherwise.
	 */
	constructor(
		size: () => { width: number; height: number },
		start: (scale: number, pane: DOMRect) => Start = () => ({
			dx: PAD,
			dy: PAD
		})
	) {
		this.#size = size;
		this.#start = start;
	}

	/** Tells whether the drawing, at its scale, is bigger than the pane: what the minimap is for. */
	get overflowing(): boolean {
		const { width, height } = this.#size();
		return (
			width * this.scale > this.paneWidth
			|| height * this.scale > this.paneHeight
		);
	}

	/**
	 * Fits the whole drawing in the pane, where it fits at a size that can be read; else at the
	 * smallest such size, where `start` puts it.
	 */
	fit = () => {
		const { width, height } = this.#size();
		if (!this.pane || !width) return;
		const r = this.pane.getBoundingClientRect();
		const whole = Math.min(
			1,
			(r.width - 2 * PAD) / width,
			(r.height - 2 * PAD) / height
		);
		this.scale = Math.max(MIN_FIT, whole);
		if (whole >= MIN_FIT) {
			this.dx = (r.width - width * this.scale) / 2;
			this.dy = Math.max(PAD, (r.height - height * this.scale) / 2);
			return;
		}
		({ dx: this.dx, dy: this.dy } = this.#start(this.scale, r));
	};

	/** Scales the drawing by `factor`, keeping the point at `x`, `y` in the pane where it is. */
	zoomAt(factor: number, x: number, y: number) {
		this.moved = true;
		const next = Math.min(3, Math.max(0.1, this.scale * factor));
		this.dx = x - ((x - this.dx) * next) / this.scale;
		this.dy = y - ((y - this.dy) * next) / this.scale;
		this.scale = next;
	}
	/** Zooms at the pointer, the wheel's turn setting by how much. */
	wheel(e: WheelEvent) {
		e.preventDefault();
		const r = this.pane!.getBoundingClientRect();
		this.zoomAt(
			Math.exp(-e.deltaY / 500),
			e.clientX - r.left,
			e.clientY - r.top
		);
	}
	/** Zooms at the pane's middle: the buttons' zoom. */
	center = (factor: number) => {
		const r = this.pane!.getBoundingClientRect();
		this.zoomAt(factor, r.width / 2, r.height / 2);
	};

	/**
	 * Starts dragging the drawing with the pointer pressed on the pane; a second one pressed with it
	 * starts a pinch instead, which zooms between the two.
	 */
	grab(e: PointerEvent) {
		this.#pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		this.#restart();
	}
	/** Moves the drawing with the pointer while it is dragged; with two, pinches. */
	follow(e: PointerEvent) {
		if (!this.#pointers.has(e.pointerId)) return;
		this.#pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (this.#pinch) {
			const [a, b] = [...this.#pointers.values()];
			const at = this.#between(a, b);
			this.zoomAt(at.apart / this.#pinch.apart, at.x, at.y);
			this.dx += at.x - this.#pinch.x;
			this.dy += at.y - this.#pinch.y;
			this.#pinch = at;
			return;
		}
		if (!this.#drag) return;
		this.moved = true;
		this.dx = e.clientX - this.#drag.x;
		this.dy = e.clientY - this.#drag.y;
	}
	/** Ends a drag, or the pinch of the pointer lifted: one still pressed drags on. */
	release = (e?: PointerEvent) => {
		if (e) this.#pointers.delete(e.pointerId);
		else this.#pointers.clear();
		this.#restart();
	};
	/** Tells whether two pointers pinch the drawing. */
	get pinching(): boolean {
		return !!this.#pinch;
	}

	/** Holds the pointers pressed on the pane, where each is now: nothing draws from it, so not state. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #pointers = new Map<number, { x: number; y: number }>();
	/** Holds the middle between two pinching pointers, in the pane, and how far apart they are. */
	#pinch: { x: number; y: number; apart: number } | undefined;
	/** Starts what the pointers pressed now do: one drags, two pinch, none do nothing. */
	#restart() {
		const [a, b] = [...this.#pointers.values()];
		this.#drag = undefined;
		this.#pinch = undefined;
		if (a && b) this.#pinch = this.#between(a, b);
		else if (a) this.#drag = { x: a.x - this.dx, y: a.y - this.dy };
	}
	#between(a: { x: number; y: number }, b: { x: number; y: number }) {
		const r = this.pane!.getBoundingClientRect();
		return {
			x: (a.x + b.x) / 2 - r.left,
			y: (a.y + b.y) / 2 - r.top,
			apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
		};
	}

	/**
	 * Moves or zooms the drawing by a key: the arrows pan, + and - zoom at the middle, 0 fits it.
	 * Tells whether the key did something.
	 */
	key(e: KeyboardEvent): boolean {
		if (e.ctrlKey || e.metaKey || e.altKey) return false;
		const step = e.shiftKey ? 160 : 40;
		const pan = (x: number, y: number) => () => {
			this.moved = true;
			this.dx += x;
			this.dy += y;
		};
		const keys: Record<string, (() => void) | undefined> = {
			ArrowLeft: pan(step, 0),
			ArrowRight: pan(-step, 0),
			ArrowUp: pan(0, step),
			ArrowDown: pan(0, -step),
			'+': () => this.center(1.25),
			'=': () => this.center(1.25),
			'-': () => this.center(1 / 1.25),
			'0': this.fit
		};
		const act = keys[e.key];
		if (!act) return false;
		e.preventDefault();
		act();
		return true;
	}

	/** Moves the drawing so its point at `x`, `y` is in the middle of the pane. */
	centerOn(x: number, y: number) {
		this.moved = true;
		const r = this.pane!.getBoundingClientRect();
		this.dx = r.width / 2 - x * this.scale;
		this.dy = r.height / 2 - y * this.scale;
	}
	/**
	 * Pans just enough to show the drawing's part at `x`, `y`, `width` by `height`, `margin` from the
	 * pane's edges; nothing where it shows already.
	 */
	reveal(x: number, y: number, width: number, height: number, margin = 24) {
		const by = (at: number, size: number, room: number) =>
			at < margin
				? margin - at
				: Math.min(0, Math.max(room - margin - (at + size), margin - at));
		const across = by(
			this.dx + x * this.scale,
			width * this.scale,
			this.paneWidth
		);
		const down = by(
			this.dy + y * this.scale,
			height * this.scale,
			this.paneHeight
		);
		if (!across && !down) return;
		this.moved = true;
		this.dx += across;
		this.dy += down;
	}
}
