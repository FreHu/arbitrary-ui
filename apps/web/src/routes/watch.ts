// Watches what the landing page's moving parts wait for: the page loaded, a part in sight.

/** Runs `run` once the page has loaded, at once if it has. Returns what cancels it. */
export function afterLoad(run: () => void): () => void {
	if (document.readyState === 'complete') {
		run();
		return () => {};
	}
	window.addEventListener('load', run, { once: true });
	return () => window.removeEventListener('load', run);
}

/**
 * Tells `seen` whether `el` is on screen with the page's tab shown, on each change, for what should
 * move only while someone can see it. Returns what stops watching.
 */
export function watchSeen(
	el: Element,
	seen: (yes: boolean) => void
): () => void {
	let onScreen = false;
	const tell = () => seen(onScreen && !document.hidden);
	document.addEventListener('visibilitychange', tell);
	const observer = new IntersectionObserver(([e]) => {
		onScreen = e?.isIntersecting ?? false;
		tell();
	});
	observer.observe(el);
	return () => {
		document.removeEventListener('visibilitychange', tell);
		observer.disconnect();
	};
}
