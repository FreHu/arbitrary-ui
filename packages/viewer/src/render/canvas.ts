import { shadowOf } from './shadow';

/**
 * Calls `changed` when the box's size or the theme changes, nothing else. A canvas must sit
 * absolutely inside such a box: its pixel buffer (CSS size × devicePixelRatio) would otherwise
 * count towards the layout of a table sized by its content, so each redraw would widen it
 * and fire the next one, until the page froze.
 */
export function watchSize(box: HTMLElement, changed: () => void): () => void {
	let last = '';
	const size = new ResizeObserver(([e]) => {
		const key = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
		if (key === last) return;
		last = key;
		changed();
	});
	size.observe(box);
	const theme = new MutationObserver(changed);
	// In a shadow root the scheme sits on an element inside it, not on the page's html.
	const shadow = shadowOf(box);
	theme.observe(shadow ?? document.documentElement, {
		attributes: true,
		attributeFilter: ['data-color-scheme'],
		subtree: !!shadow
	});
	return () => {
		size.disconnect();
		theme.disconnect();
	};
}

/** Caps a canvas's pixels: past this it costs more memory than any screen shows. */
const MAX_PIXELS = 8192;

/** Sizes the canvas buffer to its box at the screen's pixel density; false when there's nothing to draw on. */
export function fitCanvas(canvas: HTMLCanvasElement): boolean {
	const dpr = devicePixelRatio || 1;
	const w = Math.min(MAX_PIXELS, Math.round(canvas.clientWidth * dpr));
	const h = Math.min(MAX_PIXELS, Math.round(canvas.clientHeight * dpr));
	if (w < 1 || h < 1) return false;
	if (canvas.width !== w) canvas.width = w;
	if (canvas.height !== h) canvas.height = h;
	return true;
}
