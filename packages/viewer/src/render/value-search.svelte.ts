// A search over every value of the shown document, run in a worker (search.worker.ts) so the page
// never waits on it. Inline, so every host's single-file bundle carries it. A regular expression
// that holds the worker past STALL_MS gets the worker ended and a new one started on the next
// search. A host whose CSP refuses workers searches on the page, a slice at a time.
import type {
	ValueHit,
	ValuePlace,
	ValueQuery
} from '@arbitrary-ui/core/infer/value-search';
import {
	searcher,
	type SearchReply,
	type SearchRequest
} from './search-runner';
import SearchWorker from './search.worker?worker&inline';
import type { DocSource } from './validate.worker';

/** How long a regular expression may keep the worker from replying: a slice takes a few ms. */
export const STALL_MS = 1000;
/** Hits listed; past these only counted. */
export const KEEP = 1000;
const NO_PLACES: ReadonlyMap<number, ValuePlace> = new Map();

export class ValueSearch {
	/** The hits so far, in document order, the first KEEP. */
	hits = $state.raw<ValueHit[]>([]);
	/** Every match so far. */
	total = $state(0);
	/** Every match so far by its place in the document's shape (see ValuePlace). */
	places = $state.raw<ReadonlyMap<number, ValuePlace>>(NO_PLACES);
	/** The scan is still going: more hits may come. */
	searching = $state(false);
	/** `invalid`: the pattern is no regular expression; `slow`: it ran too long and was stopped. */
	problem = $state<'invalid' | 'slow'>();

	#doc: { value: unknown; source?: DocSource } = { value: undefined };
	#query?: ValueQuery;
	#id = 0;
	#worker?: Worker;
	/** The page's own searcher, when there is no worker. */
	#local?: (r: SearchRequest) => void;
	/** The worker has the document and has read it. */
	#sent = false;
	#ready = false;
	#watch?: ReturnType<typeof setTimeout>;
	readonly #stallMs: number;

	constructor(stallMs = STALL_MS) {
		this.#stallMs = stallMs;
	}

	/** The document to search: `source` is text that parses to `value`, cheaper to hand over (see DocSource). */
	setDocument(value: unknown, source?: DocSource) {
		if (value === this.#doc.value && source?.text === this.#doc.source?.text)
			return;
		this.#doc = { value, source };
		this.#sent = false;
		this.#ready = false;
		if (this.#query) this.search(this.#query);
	}

	search(query: ValueQuery) {
		this.#query = query;
		const id = ++this.#id;
		this.hits = [];
		this.total = 0;
		this.places = NO_PLACES;
		this.problem = undefined;
		this.searching = true;
		if (
			!this.#send({
				type: 'search',
				id,
				query: { ...query },
				keep: KEEP
			})
		)
			this.searching = false;
		this.#arm();
	}

	/** Stops the scan running, keeping what it found. */
	stop() {
		this.#query = undefined;
		this.#id++;
		this.searching = false;
		clearTimeout(this.#watch);
		this.#send({ type: 'stop' });
	}

	destroy() {
		clearTimeout(this.#watch);
		this.#worker?.terminate();
		this.#worker = undefined;
		this.#local = undefined;
	}

	/** Hands the document over first if the searcher hasn't got it; false when nothing can search. */
	#send(r: SearchRequest): boolean {
		const to = this.#channel();
		if (!this.#sent) {
			const { value, source } = this.#doc;
			try {
				to(source ? { type: 'doc', source } : { type: 'doc', value });
			} catch {
				// A value a worker can't receive (a class instance): searched on the page instead.
				if (!this.#worker) return false;
				this.#toPage();
				return this.#send(r);
			}
			this.#sent = true;
		}
		to(r);
		return true;
	}

	#channel(): (r: SearchRequest) => void {
		if (this.#local) return this.#local;
		if (!this.#worker) {
			try {
				const w = new SearchWorker();
				w.onmessage = (e: MessageEvent<SearchReply>) => this.#reply(e.data);
				w.onerror = () => {
					// Refused before it read anything (a CSP that allows no workers): on the page.
					if (!this.#ready) {
						this.#toPage();
						if (this.#query) this.search(this.#query);
					} else {
						this.#end();
						this.searching = false;
					}
				};
				this.#worker = w;
			} catch {
				this.#toPage();
				return this.#local!;
			}
		}
		const w = this.#worker;
		return (r) => w.postMessage(r);
	}

	#toPage() {
		this.#end();
		this.#local = searcher((r) => this.#reply(r));
	}

	#end() {
		this.#worker?.terminate();
		this.#worker = undefined;
		this.#sent = false;
		this.#ready = false;
	}

	#reply(r: SearchReply) {
		if (r.type === 'ready') {
			this.#ready = true;
			this.#arm();
			return;
		}
		if (r.id !== this.#id) return;
		if (r.hits.length) this.hits = [...this.hits, ...r.hits];
		this.total = r.total;
		if (r.places.length)
			// Replaced whole with each reply, never changed in place: not state of its own.
			// eslint-disable-next-line svelte/prefer-svelte-reactivity
			this.places = new Map([
				...this.places,
				...r.places.map((p) => [p.place, p] as const)
			]);
		this.searching = !r.done;
		if (r.invalid) this.problem = 'invalid';
		this.#arm();
	}

	/**
	 * Watches a regular expression running in the worker once the document is read: no reply in
	 * `stallMs` means one value is holding it (catastrophic backtracking), as a slice replies
	 * every few ms. Reading the document isn't watched: a large one takes seconds to parse.
	 */
	#arm() {
		clearTimeout(this.#watch);
		if (!this.#worker || !this.#ready || !this.searching || !this.#query?.regex)
			return;
		const armed = performance.now();
		this.#watch = setTimeout(() => {
			// Late by much: the page was busy, and replies may be waiting behind this. Again.
			if (performance.now() - armed > this.#stallMs + 200) {
				this.#arm();
				return;
			}
			this.#end();
			this.searching = false;
			this.problem = 'slow';
		}, this.#stallMs);
	}
}
