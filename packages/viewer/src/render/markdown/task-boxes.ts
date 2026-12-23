// Finds the task's box a click means in rendered markdown: a box is smaller than a fingertip.

/** Holds the side (px) of the square around a box that is the box's: the least WCAG 2.5.8 asks for. */
const TARGET = 24;

/** Finds the box whose square a click landed in. */
export function boxAt(
	boxes: readonly HTMLInputElement[],
	{ clientX: x, clientY: y }: MouseEvent
) {
	return boxes.find((box) => {
		const r = box.getBoundingClientRect();
		// A list open for editing is hidden, its boxes nowhere.
		if (!r.width) return false;
		const [w, h] = [Math.max(r.width, TARGET), Math.max(r.height, TARGET)];
		return (
			Math.abs(x - (r.left + r.right) / 2) <= w / 2
			&& Math.abs(y - (r.top + r.bottom) / 2) <= h / 2
		);
	});
}
