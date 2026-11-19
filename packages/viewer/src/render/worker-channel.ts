// Runs work that would hold the page (a scan, a decode's analysis, a hostile regex) in a worker,
// or on the page when the host's CSP refuses workers from blob: URLs. The work is one handler,
// written once: `serve` runs it in the worker file, `WorkerChannel` starts that worker and, when
// it can't, runs the same handler on the page. Imports nothing, so a worker's inline bundle
// stays small.

/** Sends a reply; `transfer` hands buffers over instead of copying them. */
export type Reply<Out> = (message: Out, transfer?: Transferable[]) => void;

/**
 * Describes the work: given how to reply, what to do with each message. It may keep state between
 * messages (a document sent once, then searched). `signal` aborts when the channel restarts, so
 * a long job on the page can stop between steps; in a worker the worker simply ends.
 */
export type Handler<In, Out> = (
	reply: Reply<Out>,
	signal: AbortSignal
) => (message: In) => void | Promise<void>;

/** Call it in the worker file as `serve(handler)` and nothing else. */
export function serve<In, Out>(handler: Handler<In, Out>) {
	const scope = self as unknown as {
		postMessage(m: Out, transfer?: Transferable[]): void;
		onmessage: ((e: MessageEvent<In>) => void) | null;
	};
	const handle = handler(
		(m, transfer) => scope.postMessage(m, transfer ?? []),
		new AbortController().signal
	);
	scope.onmessage = (e) => {
		const done = handle(e.data);
		// A handler that rejects fails the worker as one that throws does: the page hears it (onLost).
		if (done instanceof Promise)
			done.catch((err: unknown) =>
				setTimeout(() => {
					throw err;
				})
			);
	};
}

export interface ChannelOptions<In, Out> {
	/** Starts the worker, as Vite builds it: `import W from './x.worker?worker&inline'`, then `() => new W()`. */
	worker: () => Worker;
	/**
	 * Gives the same work, for the page when there is no worker. Left out, work too heavy for the page
	 * doesn't run there: no worker means `onLost`.
	 */
	handler?: Handler<In, Out>;
	onReply: (message: Out) => void;
	/** Is called when the work stopped and can't go on: its worker failed after it began, or there is none to run it. */
	onLost?: () => void;
	/** Makes a copy the worker can receive, when a message can't be cloned (Svelte's `$state.snapshot`). */
	plain?: (message: In) => In;
}

/** Runs one kind of work in one worker (or the page); `restart` drops what it was doing. */
export class WorkerChannel<In, Out> {
	#o: ChannelOptions<In, Out>;
	#worker?: Worker;
	#onPage?: (message: In) => void | Promise<void>;
	#abort = new AbortController();
	/**
	 * Holds what this run was sent until the worker first replied, to send again on the page if it
	 * fails before then; after, a failure loses the work, so nothing more is kept.
	 */
	#sent: { message: In; transfer?: Transferable[] }[] = [];
	#replied = false;
	#noWorker = false;

	constructor(options: ChannelOptions<In, Out>) {
		this.#o = options;
	}

	/** Tells whether the work runs on the page: no worker could start here. */
	get onPage(): boolean {
		return this.#noWorker;
	}

	/** Throws what posting throws (a message that can't be cloned even `plain`), sending nothing. */
	send(message: In, transfer?: Transferable[]) {
		const w = this.#noWorker ? undefined : this.#start();
		if (!w) return this.#toPage(message);
		try {
			w.postMessage(message, transfer ?? []);
		} catch (e) {
			if (!this.#o.plain || !(e instanceof DOMException)) throw e;
			message = this.#o.plain(message);
			w.postMessage(message, transfer ?? []);
		}
		if (!this.#replied) this.#sent.push({ message, transfer });
	}

	/** Moves the work to the page from now on (what a worker can't be sent, the page can take). */
	toPage() {
		this.restart();
		this.#noWorker = true;
	}

	/** Drops the work under way: the worker ends (a runaway loop with it), replies to it are ignored. */
	restart() {
		this.#abort.abort();
		this.#abort = new AbortController();
		this.#worker?.terminate();
		this.#worker = undefined;
		this.#onPage = undefined;
		this.#sent = [];
		this.#replied = false;
	}

	destroy() {
		this.restart();
	}

	#start(): Worker | undefined {
		if (this.#worker) return this.#worker;
		let w: Worker;
		try {
			w = this.#o.worker();
		} catch {
			this.#noWorker = true;
			return undefined;
		}
		w.onmessage = (e: MessageEvent<Out>) => {
			if (w !== this.#worker) return;
			this.#replied = true;
			this.#sent = [];
			this.#o.onReply(e.data);
		};
		// Refused before it replied (a CSP, a worker that didn't load): the page does the work,
		// sent what the worker was. After it replied, the work was under way and is lost.
		w.onerror = () => {
			if (w !== this.#worker) return;
			const sent = this.#sent;
			const replied = this.#replied;
			this.restart();
			if (replied) return this.#o.onLost?.();
			this.#noWorker = true;
			try {
				for (const s of sent) this.send(s.message, s.transfer);
			} catch {
				// A transferred buffer went with the worker: nothing to send again.
				this.restart();
				this.#o.onLost?.();
			}
		};
		this.#worker = w;
		return w;
	}

	#toPage(message: In) {
		const handler = this.#o.handler;
		if (!handler) return this.#o.onLost?.();
		const signal = this.#abort.signal;
		this.#onPage ??= handler((m) => {
			if (!signal.aborted) this.#o.onReply(m);
		}, signal);
		const done = this.#onPage(message);
		if (done instanceof Promise)
			done.catch((e: unknown) => {
				console.error(e);
				if (!signal.aborted) this.#o.onLost?.();
			});
	}
}
