// Searches every value of the shown document in a worker (search.worker.ts) so the page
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
import { WorkerChannel } from './worker-channel';
import type { DocSource } from './doc-source';

/** Sets how long a regular expression may keep the worker from replying: a slice takes a few ms. */
export const STALL_MS = 1000;
/** Limits the hits listed; past these only counted. */
export const KEEP = 1000;
const NO_PLACES: ReadonlyMap<number, ValuePlace> = new Map();

export class ValueSearch {
	/** Holds the hits so far, in document order, the first KEEP. */
	hits = $state.raw<ValueHit[]>([]);
	/** Counts every match so far, and every occurrence in them: the steps a find makes. */
	total = $state(0);
	occurrences = $state(0);
	/** Counts every match so far by its place in the document's shape (see ValuePlace). */
	places = $state.raw<ReadonlyMap<number, ValuePlace>>(NO_PLACES);
	/** The scan is still going: more hits may come. */
	searching = $state(false);
	/** Says what is wrong with the search. `invalid`: the pattern is no regular expression; `slow`: it ran too long and was stopped. */
	problem = $state<'invalid' | 'slow'>();

	#doc: { value: unknown; source?: DocSource } = { value: undefined };
	#query?: ValueQuery;
	#id = 0;
	/** Runs the searcher in its worker, or on the page where a worker is refused before it read anything. */
	#channel = new WorkerChannel<SearchRequest, SearchReply>({
		worker: () => new SearchWorker(),
		handler: (reply) => searcher(reply),
		onReply: (r) => this.#reply(r),
		// The worker failed once it was searching: what it found stands, no more comes.
		onLost: () => {
			this.#end();
			this.searching = false;
		}
	});

	/** The searcher has the document, and has read it. */
	#sent = false;
	#ready = false;
	#watch?: ReturnType<typeof setTimeout>;
	readonly #stallMs: number;

	constructor(stallMs = STALL_MS) {
		this.#stallMs = stallMs;
	}

	/** Sets the document to search: `source` is text that parses to `value`, cheaper to hand over (see DocSource). */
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
		this.occurrences = 0;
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
		this.#channel.destroy();
	}

	/** Hands the document over first if the searcher hasn't got it; false when nothing can search. */
	#send(r: SearchRequest): boolean {
		if (!this.#sent) {
			const { value, source } = this.#doc;
			try {
				this.#channel.send(
					source ? { type: 'doc', source } : { type: 'doc', value }
				);
			} catch {
				// A value a worker can't receive (a class instance): searched on the page instead.
				if (this.#channel.onPage) return false;
				this.#channel.toPage();
				this.#end();
				return this.#send(r);
			}
			this.#sent = true;
		}
		this.#channel.send(r);
		return true;
	}

	/** Ends the searcher's run: the next search hands it the document again. */
	#end() {
		this.#channel.restart();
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
		this.occurrences = r.occurrences;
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
		if (
			this.#channel.onPage
			|| !this.#ready
			|| !this.searching
			|| !this.#query?.regex
		)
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
