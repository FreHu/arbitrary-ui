// What a phone's on-screen keyboard does to the page. It mostly leaves the window's size as it was and
// shrinks only the visual viewport (iOS, Chrome on Android), yet still may send the window a `resize`;
// an app on an iPhone's home screen, or an older Android web view, shrinks the window's height too.

/**
 * Calls `f` on a `resize` that left the window at another size than it had, not on one the keyboard
 * alone sends. Returns what stops it.
 */
export function onWindowResize(f: () => void): () => void {
	let width = innerWidth;
	let height = innerHeight;
	const resized = () => {
		if (innerWidth === width && innerHeight === height) return;
		width = innerWidth;
		height = innerHeight;
		f();
	};
	addEventListener('resize', resized);
	return () => removeEventListener('resize', resized);
}

/** Finds the part of the window on screen, in the window's own coordinates: all of it, unless a pinch zoomed in or a keyboard is up. */
export function visiblePart(): {
	left: number;
	top: number;
	width: number;
	height: number;
} {
	const seen = visualViewport;
	return seen
		? {
				left: seen.offsetLeft,
				top: seen.offsetTop,
				width: seen.width,
				height: seen.height
			}
		: { left: 0, top: 0, width: innerWidth, height: innerHeight };
}

/** Counts how much of the window's foot the keyboard covers: a browser may lay it over the page. */
export function coveredAtFoot(): number {
	const seen = visualViewport;
	return seen
		? Math.max(0, Math.round(innerHeight - seen.height - seen.offsetTop))
		: 0;
}

/** Calls `f` as what is on screen changes size or moves over the page. Returns what stops it. */
export function onVisibleChange(f: () => void): () => void {
	const seen = visualViewport;
	seen?.addEventListener('resize', f);
	seen?.addEventListener('scroll', f);
	return () => {
		seen?.removeEventListener('resize', f);
		seen?.removeEventListener('scroll', f);
	};
}
