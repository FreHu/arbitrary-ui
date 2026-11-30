/** Describes what identifies a request in DevTools' network log. */
interface LoggedRequest {
	startedDateTime: string;
	request: { method: string; url: string };
}

/**
 * Remembers which entries of the network log were taken: a request can come both from the log and
 * as it finishes. Two requests of one method and URL are two when they started at different times.
 */
export class TakenRequests {
	readonly #keys = new Set<string>();

	/** Tells whether the request was not taken before, and takes it. */
	take(r: LoggedRequest): boolean {
		const key = `${r.startedDateTime} ${r.request.method} ${r.request.url}`;
		if (this.#keys.has(key)) return false;
		this.#keys.add(key);
		return true;
	}

	/** Forgets every request taken, as a navigation starts the list afresh. */
	clear() {
		this.#keys.clear();
	}
}
