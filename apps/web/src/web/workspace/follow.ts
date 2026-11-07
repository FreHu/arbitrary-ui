// An open file that something else writes to (a log) shows its new text without a click into
// the page: checked about once a second while the page is visible.

/** After the page has drawn what a check changed: its cost belongs to the check. */
const painted = () =>
	new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r)));

/**
 * Runs `check` about every `every` ms while the page is visible, never two at once. A check
 * that takes long, reading and drawing a big file, spaces the next one out to twice its time,
 * so the page is idle at least half of it. Returns a stop.
 */
export function followDisk(
	check: () => Promise<unknown>,
	every = 1000
): () => void {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const run = async () => {
		const start = performance.now();
		if (document.visibilityState === 'visible') {
			await check().catch(() => {});
			await painted();
		}
		if (stopped) return;
		timer = setTimeout(
			() => void run(),
			Math.max(every, 2 * (performance.now() - start))
		);
	};
	timer = setTimeout(() => void run(), every);
	return () => {
		stopped = true;
		clearTimeout(timer);
	};
}
