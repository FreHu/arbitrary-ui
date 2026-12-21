interface TaskScheduler {
	postTask?: (f: () => void, o: { priority: string }) => Promise<void>;
}

/**
 * Hands control back to the browser between two slices of long work. In the `background` until it has
 * nothing more pressing: timers, a worker's answer and the rest of the page go first. As
 * `user-visible` in turn with those, for work whose result is waited on. Not scheduler.yield, whose
 * continuation goes ahead of them and holds them off until the whole work is done.
 */
export function yieldToPage(
	priority: 'background' | 'user-visible'
): Promise<void> {
	const { scheduler } = globalThis as { scheduler?: TaskScheduler };
	return scheduler?.postTask
		? scheduler.postTask(() => {}, { priority })
		: new Promise((r) => setTimeout(r));
}
