// Measures how far down the page a table's box starts, for the box to leave that room above it.
import { shadowOf } from '../shadow';

/**
 * Tells `set` how far below the page's top `box` starts, where it starts near that top: a box that
 * tall less ends on the screen, its page controls with it. A page has its own room above the table
 * (its padding, the toolbar, a browser's bars), which no fixed height guesses. Gives undefined
 * further down the page, and in a pane that sizes the box by itself (a size container, whose height
 * `100cqh` is). Returns what stops it.
 */
export function followBoxTop(
	box: HTMLElement,
	set: (px: number | undefined) => void
): () => void {
	const around: Element[] = [];
	for (
		let at: Element | null = box.parentElement;
		at;
		at = at.parentElement ?? shadowOf(at)?.host ?? null
	) {
		if (getComputedStyle(at).containerType === 'size') return () => {};
		around.push(at);
	}
	let frame = 0;
	const measure = () => {
		frame = 0;
		const top = box.getBoundingClientRect().top + scrollY;
		set(top < innerHeight / 3 ? Math.ceil(top) : undefined);
	};
	// What stands above the box changes the height of what holds them both: a toolbar that wraps, a
	// section folded, a host's banner that goes.
	const later = () => (frame ||= requestAnimationFrame(measure));
	const resized = new ResizeObserver(later);
	for (const el of around) resized.observe(el);
	addEventListener('resize', later);
	return () => {
		resized.disconnect();
		cancelAnimationFrame(frame);
		removeEventListener('resize', later);
	};
}
