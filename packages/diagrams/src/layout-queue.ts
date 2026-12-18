// Lines up the layouts the page's diagrams ask for, for one worker: one at a time, each diagram's
// latest request only, a request nobody waits for any more dropped. What comes back is kept in
// a LayoutCache for every diagram that asks the same.
import type { LayoutRequest } from './dagre-run';
import type { LayoutCache } from './layout-cache';
import type { LayoutMessage, LayoutReply } from './layout-handler';

interface Waiting {
	key: string;
	request: LayoutRequest;
	/** Is called once the layout for `key` is in the cache. */
	then: () => void;
}

export interface QueueOptions {
	/** Sends a request to the worker (or the page, which may reply before this returns). */
	send: (m: LayoutMessage) => void;
	/** Ends the request under way: its worker stops, and nothing comes back for it. */
	restart: () => void;
	cache: LayoutCache;
}

export class LayoutQueue {
	#o: QueueOptions;
	/** Holds each asker's latest request, oldest asker first. */
	#waiting = new Map<object, Waiting>();
	#flight?: { id: number; key: string };
	#id = 0;

	constructor(options: QueueOptions) {
		this.#o = options;
	}

	/**
	 * Lays out `request`, named `key`, for `owner`, replacing what `owner` asked before; `then` runs
	 * once it is in the cache. Sends nothing before a microtask: a `$derived` may ask, and a page
	 * without a worker replies at once.
	 */
	ask(owner: object, key: string, request: LayoutRequest, then: () => void) {
		this.#waiting.set(owner, { key, request, then });
		queueMicrotask(() => this.#next());
	}

	/** Forgets what `owner` asked: its diagram is gone. */
	drop(owner: object) {
		this.#waiting.delete(owner);
		queueMicrotask(() => this.#next());
	}

	/** Takes a reply from the worker. */
	reply(r: LayoutReply) {
		const flight = this.#flight;
		if (r.id !== flight?.id) return;
		this.#flight = undefined;
		this.#o.cache.set(flight.key, r.result);
		this.#settle(flight.key);
		this.#next();
	}

	/** Sends the request under way again: the worker running it was lost. */
	lost() {
		this.#flight = undefined;
		this.#next();
	}

	#settle(key: string) {
		for (const [owner, w] of this.#waiting)
			if (w.key === key) {
				this.#waiting.delete(owner);
				w.then();
			}
	}

	#next() {
		const flight = this.#flight;
		if (flight) {
			// Still wanted: let it finish. Nobody's any more (an edit since, a layout choice): stop it.
			if ([...this.#waiting.values()].some((w) => w.key === flight.key)) return;
			this.#flight = undefined;
			this.#o.restart();
		}
		for (const w of this.#waiting.values()) {
			if (this.#o.cache.get(w.key)) {
				this.#settle(w.key);
				continue;
			}
			const id = ++this.#id;
			this.#flight = { id, key: w.key };
			this.#o.send({ id, request: w.request });
			return;
		}
	}
}
