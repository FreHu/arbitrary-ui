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

	/** Starts dragging the drawing with the pointer pressed on the pane. */
	grab(e: PointerEvent) {
		this.#drag = { x: e.clientX - this.dx, y: e.clientY - this.dy };
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}
	/** Moves the drawing with the pointer, while it is dragged. */
	follow(e: PointerEvent) {
		if (!this.#drag) return;
		this.moved = true;
		this.dx = e.clientX - this.#drag.x;
		this.dy = e.clientY - this.#drag.y;
	}
	/** Ends a drag. */
	release = () => {
		this.#drag = undefined;
	};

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
