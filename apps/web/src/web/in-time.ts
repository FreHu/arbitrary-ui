/** Waits for `work` up to `ms`: its result, or undefined when it failed or hasn't answered by then. */
export function inTime<T>(
	work: Promise<T>,
	ms: number
): Promise<T | undefined> {
	return Promise.race([
		work.catch(() => undefined),
		new Promise<undefined>((done) => setTimeout(done, ms))
	]);
}
