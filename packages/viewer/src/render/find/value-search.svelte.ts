// Searches every value of the shown document in a worker (search.worker.ts) so the page
// never waits on it. Inline, so every host's single-file bundle carries it. A regular expression
// that holds the worker past STALL_MS gets the worker ended and a new one started on the next
// search. A host whose CSP refuses workers searches on the page, a slice at a time.
import type {
	ListedHits,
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
import { WorkerChannel } from '../worker-channel';
import type { DocSource } from '../doc-source';
import { inBackground } from '../in-background';
import { yieldToPage } from '../yield';
import { ShownTexts, type ShownBy } from '@arbitrary-ui/core/infer/shown-texts';
import { writtenPlaces } from '@arbitrary-ui/core/infer/values/written-digits';

/** Sets how long a regular expression may keep the worker from replying: a slice takes a few ms. */
export const STALL_MS = 1000;
/** Limits the values listed, and the field names: past these only counted, and fetched with `more` as a find steps to them. */
export const KEEP = 1000;
const NO_HITS: ListedHits = { hits: [], listed: [], before: [] };
const NO_PLACES: ReadonlyMap<number, ValuePlace> = new Map();

/** Holds a run of matches fetched with `more`: `from` is the first's place among every match. */
export interface MoreHits {
	from: number;
	hits: ValueHit[];
	/** Counts, per hit, the occurrences in the matches before it. */
	before: number[];
}

/** Limits the work on shown texts between two chances for the page to paint and take input. */
const SLICE_MS = 8;

export class ValueSearch {
	/** Holds the hits listed so far, in document order: the first KEEP values, and every field name up to as many. */
	found = $state.raw<ListedHits>(NO_HITS);
	/** Counts every match so far, and every occurrence in them: the steps a find makes. */
	total = $state(0);
	occurrences = $state(0);
	/** Counts every match so far by its place in the document's shape (see ValuePlace). */
	places = $state.raw<ReadonlyMap<number, ValuePlace>>(NO_PLACES);
	/** Holds the matches `more` fetched last, for the search `found` came from. */
	fetched = $state.raw<MoreHits>();
	/** The scan is still going: more hits may come. */
	searching = $state(false);
	/** Says what is wrong with the search. `invalid`: the pattern is no regular expression; `slow`: it ran too long and was stopped. */
	problem = $state<'invalid' | 'slow'>();

	#doc: { value: unknown; source?: DocSource } = { value: undefined };
	#query?: ValueQuery;
	/** Says how the document's values show; undefined where they are searched as written alone. */
	#by?: ShownBy;
	/** Works out the texts the values show as, for the document and `#by` as they are; made with the first search. */
	#texts?: ShownTexts;
	/** Says the texts are being worked out: one run at a time. */
	#working = false;
	#id = 0;
	/** Holds the search `found` came from: a stopped one's stay, and `more` reaches past them. */
	#shown = 0;
	/** Holds what waits for the matches `more` asked for; a newer question answers it with none. */
	#more?: (m: MoreHits | undefined) => void;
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
	/** Says the searcher waits for shown texts: its silence is no stall. */
	#waiting = false;
	readonly #stallMs: number;

	constructor(stallMs = STALL_MS) {
		this.#stallMs = stallMs;
	}

	/** Sets the document to search: `source` is text that parses to `value`, cheaper to hand over (see DocSource). */
	setDocument(value: unknown, source?: DocSource) {
		if (value === this.#doc.value && source?.text === this.#doc.source?.text)
			return;
		this.#doc = { value, source };
		this.#texts = undefined;
		this.#sent = false;
		this.#ready = false;
		if (this.#query) this.search(this.#query);
	}

	/** Sets how the document's values show, so what they read as is found too; the same again changes nothing. */
	setShownBy(by: ShownBy | undefined) {
		if (by === this.#by) return;
		this.#by = by;
		this.#texts = undefined;
		if (this.#sent) this.#send({ type: 'shownAnew', awaitsShown: !!by });
		if (this.#query) this.search(this.#query);
	}

	/**
	 * Works out the texts the values show as and hands them over, a slice at a time while a search is
	 * on: the first at once, so a small document's are all in with its first search. On the page, as
	 * the formats, the UI's words and the plugins would weigh fifty times what the worker does.
	 */
	#work() {
		const by = this.#by;
		// Not to a searcher that ended: the next search hands over the document and starts them again.
		if (!by || !this.#query || !this.#sent) return;
		const texts = (this.#texts ??= new ShownTexts(this.#doc.value, by));
		if (texts.done) return;
		const until = performance.now() + SLICE_MS;
		this.#send({
			type: 'shown',
			texts: texts.step(() => performance.now() > until)
		});
		this.#arm();
		if (texts.done || this.#working) return;
		this.#working = true;
		inBackground(
			yieldToPage('user-visible').then(() => {
				this.#working = false;
				this.#work();
			})
		);
	}

	search(query: ValueQuery) {
		this.#query = query;
		const id = ++this.#id;
		this.#shown = id;
		this.#answerMore(undefined);
		this.fetched = undefined;
		this.found = NO_HITS;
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
		this.#work();
	}

	/** Stops the scan running, keeping what it found. */
	stop() {
		this.#query = undefined;
		this.#id++;
		this.searching = false;
		clearTimeout(this.#watch);
		this.#send({ type: 'stop' });
	}

	/**
	 * Fetches the matches from the `from`th on, up to `count`, the ones `found` leaves out too. Answers
	 * none when the searcher no longer has them: a new search, or a worker ended.
	 */
	more(from: number, count = KEEP): Promise<MoreHits | undefined> {
		this.#answerMore(undefined);
		if (!this.#sent || !this.#shown) return Promise.resolve(undefined);
		const answer = new Promise<MoreHits | undefined>(
			(resolve) => (this.#more = resolve)
		);
		this.#send({ type: 'more', id: this.#shown, from, count });
		return answer;
	}

	#answerMore(m: MoreHits | undefined) {
		const more = this.#more;
		this.#more = undefined;
		more?.(m);
	}

	destroy() {
		this.#query = undefined;
		clearTimeout(this.#watch);
		this.#answerMore(undefined);
		this.#channel.destroy();
	}

	/** Hands the document over first if the searcher hasn't got it; false when nothing can search. */
	#send(r: SearchRequest): boolean {
		if (!this.#sent) {
			const { value, source } = this.#doc;
			// Handed over from the first again: this searcher has none of them.
			this.#texts = undefined;
			const awaitsShown = !!this.#by;
			try {
				this.#channel.send(
					source
						? { type: 'doc', source, awaitsShown }
						: {
								type: 'doc',
								value,
								written: writtenPlaces(value),
								awaitsShown
							}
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
		this.#answerMore(undefined);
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
		if (r.type === 'more') {
			if (r.id === this.#shown && r.hits.length) {
				const { from, hits, before } = r;
				this.fetched = { from, hits, before };
				this.#answerMore(this.fetched);
			} else this.#answerMore(undefined);
			return;
		}
		if (r.id !== this.#id) return;
		if (r.hits.length || r.counts.length) {
			const was = this.found;
			const hits = [...was.hits, ...r.hits];
			for (const [at, count] of r.counts) hits[at] = { ...hits[at], count };
			this.found = {
				hits,
				listed: [...was.listed, ...r.listed],
				before: [...was.before, ...r.before]
			};
		}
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
		this.#waiting = !!r.waiting;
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
			|| this.#waiting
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
