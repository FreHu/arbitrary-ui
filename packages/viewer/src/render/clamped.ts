/**
 * Marks a table cell whose two lines hide some of its text (`data-cut` on its `.au-long`), now and
 * whenever its size changes (a column resized, the window narrowed): the arrow that opens the text
 * below shows by it (hooks.css). An attribute, not state: scrolling reuses the cells, and an arrow
 * made and removed for each new text cost a quarter more than the scrolling itself. One observer for
 * every such cell, which reads the layout once it is done, of the cells drawn alone.
 */
const observer =
	typeof ResizeObserver === 'undefined'
		? undefined
		: new ResizeObserver((entries) => {
				// Every cell read before any is written, so the layout is worked out once.
				const cut = entries.map(
					({ target }) => target.scrollHeight > target.clientHeight + 1
				);
				entries.forEach(({ target }, i) => mark(target, cut[i]));
				const hear = entries.flatMap(
					({ target }, i) => (cut[i] && told.get(target)) || []
				);
				// In the next frame: what hears it may change the layout this one is measuring.
				if (hear.length)
					requestAnimationFrame(() => hear.forEach((tell) => tell()));
			});

/** Holds who asked to hear that an element's text is cut. */
const told = new WeakMap<Element, () => void>();

/** Finds the cell's box that carries the mark and the arrow; none outside a table's cell. */
const boxOf = (el: Element) => el.closest('.au-long');

function mark(el: Element, cut: boolean) {
	const box = boxOf(el);
	if (box && box.hasAttribute('data-cut') !== cut)
		box.toggleAttribute('data-cut', cut);
}

/**
 * Holds the boxes whose text went, until the next microtask: a reused cell gets its next text by then
 * and keeps its mark until measured, so a mark that stays is never taken off and put back.
 */
const left = new Set<Element>();
function leave(el: Element) {
	const box = boxOf(el);
	if (!box) return;
	if (!left.size)
		queueMicrotask(() => {
			for (const b of left) b.removeAttribute('data-cut');
			left.clear();
		});
	left.add(box);
}

/**
 * Attaches to the element clamped to two lines; not `measured`, it shows a glimpse, which always has
 * more. `oncut` hears each time the text is found cut.
 */
export function markCut(
	el: HTMLElement,
	measured: boolean,
	oncut?: () => void
) {
	const box = boxOf(el);
	if (box) left.delete(box);
	if (measured && oncut) told.set(el, oncut);
	if (measured) observer?.observe(el);
	else {
		mark(el, true);
		// Once drawn: what hears it may open the row, which is drawing now.
		if (oncut) queueMicrotask(oncut);
	}
	return () => {
		told.delete(el);
		if (measured) observer?.unobserve(el);
		leave(el);
	};
}
