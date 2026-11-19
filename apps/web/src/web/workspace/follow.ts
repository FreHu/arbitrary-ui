// An open file that something else writes to (a log) shows its new text without a click into
// the page: checked about once a second while the page is visible.

import { inBackground } from '@arbitrary-ui/viewer/render/in-background';

/** Waits until the page has drawn what a check changed: its cost belongs to the check. */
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
	/** Remembers a check that throws, so it is told once, not every second it keeps throwing. */
	let failing = false;
	const run = async () => {
		const start = performance.now();
		if (document.visibilityState === 'visible') {
			await check().then(
				() => (failing = false),
				(e: unknown) => {
					if (!failing) console.warn('Following the open file failed:', e);
					failing = true;
				}
			);
			await painted();
		}
		if (stopped) return;
		timer = setTimeout(
			() => inBackground(run()),
			Math.max(every, 2 * (performance.now() - start))
		);
	};
	timer = setTimeout(() => inBackground(run()), every);
	return () => {
		stopped = true;
		clearTimeout(timer);
	};
}
