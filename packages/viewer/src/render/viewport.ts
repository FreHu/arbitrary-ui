// What a phone's on-screen keyboard does to the page. It mostly leaves the window's size as it was and
// shrinks only the visual viewport (iOS, Chrome on Android), yet still may send the window a `resize`;
// an app on an iPhone's home screen, or an older Android web view, shrinks the window's height too.

/** Tells whether the pointer is a finger, as the styles' `(pointer: coarse)` does. */
export const touchPointer = () => matchMedia('(pointer: coarse)').matches;

/**
 * Calls `f` on a `resize` that left the window at another size than it had, not on one the keyboard
 * alone sends. While `typing` says the reader types with a finger's keyboard, a change of the height
 * alone is that keyboard's too. Returns what stops it.
 */
export function onWindowResize(
	f: () => void,
	typing: () => boolean = () => false
): () => void {
	let width = innerWidth;
	let height = innerHeight;
	const resized = () => {
		if (innerWidth === width && (innerHeight === height || typing())) return;
		width = innerWidth;
		height = innerHeight;
		f();
	};
	addEventListener('resize', resized);
	return () => removeEventListener('resize', resized);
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
