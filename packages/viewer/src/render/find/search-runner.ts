// Answers a search over every value of a document (see value-search.ts), message by message:
// in a worker (search.worker.ts), or on the page where a host refuses workers. A slice at a time,
// so a newer query is read between slices and replaces the one running.
import {
	ValueList,
	valueMatcher,
	ValueScan,
	type ValueHit,
	type ValuePlace,
	type ValueQuery
} from '@arbitrary-ui/core/infer/value-search';
import { documentOf, type DocSource } from '../doc-source';
import type { WrittenPlace } from '@arbitrary-ui/core/infer/values/written-digits';

export type SearchRequest =
	/** Hands over the document to search: the value itself, or text that parses to it (see DocSource). */
	| {
			type: 'doc';
			value?: unknown;
			source?: DocSource;
			/** Locates the written digits of the value's numbers, which a copy loses (writtenPlaces). */
			written?: WrittenPlace[];
			/** Says the texts its values show as follow, in `shown` messages. */
			awaitsShown?: boolean;
	  }
	/** Gives the texts the next values show as, in the document's order: null for one that shows as written. */
	| { type: 'shown'; texts: (string | null)[] }
	/** Says values show another way: the texts so far go, and new ones follow where `awaitsShown`. */
	| { type: 'shownAnew'; awaitsShown: boolean }
	/** Drops the search running, if any, and starts this one. */
	| { type: 'search'; id: number; query: ValueQuery; keep: number }
	/** Asks for the matches from the `from`th on, up to `count`, the ones past `keep` too: a find steps through them. */
	| { type: 'more'; id: number; from: number; count: number }
	| { type: 'stop' };

export type SearchReply =
	/** Says the document is read; from here on each slice ends with a reply. */
	| { type: 'ready' }
	| {
			type: 'hits';
			id: number;
			/** Holds what was listed since the last reply for this search. */
			hits: ValueHit[];
			/** Holds, per hit, its place among every match, and the occurrences in the matches before it. */
			listed: number[];
			before: number[];
			/** Holds how many rows have a field listed before, where more came since: by its place among those listed. */
			counts: [hit: number, count: number][];
			total: number;
			/** Counts every occurrence in the matches so far: the steps a find makes. */
			occurrences: number;
			/** Lists the places in the shape whose count changed since the last reply (see ValuePlace). */
			places: ValuePlace[];
			done: boolean;
			/** Says the search stands still until the next `shown` message. */
			waiting?: boolean;
			/** Says the query is a regular expression that isn't one. */
			invalid?: boolean;
	  }
	| {
			type: 'more';
			id: number;
			from: number;
			/** Holds the matches asked for, as many as are found so far; none when the search is gone. */
			hits: ValueHit[];
			/** Counts, per hit, the occurrences in the matches before it. */
			before: number[];
	  };

/** Sets how long a slice scans before it replies with what it found and looks for a newer query. */
const SLICE_MS = 12;

/** Answers SearchRequests through `post`. */
export function searcher(
	post: (r: SearchReply) => void
): (r: SearchRequest) => void {
	let doc: unknown;
	let list: ValueList | undefined;
	/** Holds the shown texts handed over, for a list made anew; undefined where none are to come. */
	let shown: (string | null)[] | undefined;
	let current: { id: number; scan: ValueScan } | undefined;
	/** Holds the latest search, running or not, for the matches a find steps to past those sent. */
	let latest: { id: number; scan: ValueScan } | undefined;

	// A message to itself runs the next slice after any request that came in meanwhile, which
	// setTimeout would delay by 4 ms each time.
	const next = new MessageChannel();
	let queued = false;
	const queue = () => {
		if (queued) return;
		queued = true;
		next.port2.postMessage(null);
	};
	next.port1.onmessage = () => {
		queued = false;
		if (!current) return;
		const { id, scan } = current;
		const until = performance.now() + SLICE_MS;
		const done = scan.step(() => performance.now() > until);
		post({
			type: 'hits',
			id,
			...scan.take(),
			counts: scan.takeCounts(),
			total: scan.total,
			occurrences: scan.occurrences,
			places: scan.takePlaces(),
			done,
			waiting: scan.waiting
		});
		if (done) current = undefined;
		else if (!scan.waiting) queue();
	};

	const answer = (id: number, invalid = false) => {
		current = latest = undefined;
		post({
			type: 'hits',
			id,
			hits: [],
			listed: [],
			before: [],
			counts: [],
			total: 0,
			occurrences: 0,
			places: [],
			done: true,
			invalid
		});
	};

	return (r) => {
		if (r.type === 'doc') {
			current = latest = undefined;
			list = undefined;
			doc = documentOf(r);
			shown = r.awaitsShown ? [] : undefined;
			post({ type: 'ready' });
		} else if (r.type === 'shown') {
			if (!shown) return;
			for (const text of r.texts) shown.push(text);
			list?.addShown(r.texts);
			if (current) queue();
		} else if (r.type === 'shownAnew') {
			current = latest = undefined;
			shown = r.awaitsShown ? [] : undefined;
			list?.resetShown(r.awaitsShown);
		} else if (r.type === 'stop') current = undefined;
		else if (r.type === 'more') {
			const scan = latest?.id === r.id ? latest.scan : undefined;
			post({
				type: 'more',
				id: r.id,
				from: r.from,
				...(scan?.hitsFrom(r.from, r.count) ?? { hits: [], before: [] })
			});
		} else {
			let matcher;
			try {
				matcher = valueMatcher(r.query);
			} catch {
				answer(r.id, true);
				return;
			}
			if (!matcher) {
				answer(r.id);
				return;
			}
			// Collected once per document; again only when the query asks for field names and these lack them.
			if (!list || (r.query.keys && !list.keys)) {
				list = new ValueList(doc, r.query.keys, !!shown);
				if (shown) list.addShown(shown);
			}
			current = latest = {
				id: r.id,
				scan: new ValueScan(list, matcher, r.keep)
			};
			queue();
		}
	};
}
