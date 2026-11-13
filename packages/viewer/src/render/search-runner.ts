// What answers a search over every value of a document (see value-search.ts), message by message:
// in a worker (search.worker.ts), or on the page where a host refuses workers. A slice at a time,
// so a newer query is read between slices and replaces the one running.
import { parseJson } from '@arbitrary-ui/core/infer/json';
import {
	ValueList,
	valueMatcher,
	ValueScan,
	type ValueHit,
	type ValuePlace,
	type ValueQuery
} from '@arbitrary-ui/core/infer/value-search';
import type { DocSource } from './validate.worker';

export type SearchRequest =
	/** The document to search: the value itself, or text that parses to it (see DocSource). */
	| { type: 'doc'; value?: unknown; source?: DocSource }
	/** Drops the search running, if any, and starts this one. */
	| { type: 'search'; id: number; query: ValueQuery; keep: number }
	| { type: 'stop' };

export type SearchReply =
	/** The document is read; from here on each slice ends with a reply. */
	| { type: 'ready' }
	| {
			type: 'hits';
			id: number;
			/** Found since the last reply for this search. */
			hits: ValueHit[];
			total: number;
			/** The places in the shape whose count changed since the last reply (see ValuePlace). */
			places: ValuePlace[];
			done: boolean;
			/** The query is a regular expression that isn't one. */
			invalid?: boolean;
	  };

/** How long a slice scans before it replies with what it found and looks for a newer query. */
const SLICE_MS = 12;

/** A handler for SearchRequests that answers through `post`. */
export function searcher(
	post: (r: SearchReply) => void
): (r: SearchRequest) => void {
	let doc: unknown;
	let list: ValueList | undefined;
	let current: { id: number; scan: ValueScan } | undefined;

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
			hits: scan.take(),
			total: scan.total,
			places: scan.takePlaces(),
			done
		});
		if (done) current = undefined;
		else queue();
	};

	const answer = (id: number, invalid = false) => {
		current = undefined;
		post({
			type: 'hits',
			id,
			hits: [],
			total: 0,
			places: [],
			done: true,
			invalid
		});
	};

	return (r) => {
		if (r.type === 'doc') {
			current = undefined;
			list = undefined;
			doc = read(r);
			post({ type: 'ready' });
		} else if (r.type === 'stop') current = undefined;
		else {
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
			if (!list || (r.query.keys && !list.keys))
				list = new ValueList(doc, r.query.keys);
			current = { id: r.id, scan: new ValueScan(list, matcher, r.keep) };
			queue();
		}
	};
}

function read({ value, source }: Extract<SearchRequest, { type: 'doc' }>) {
	if (!source) return value;
	const parsed = parseJson(source.text);
	return source.key === undefined
		? parsed
		: (parsed as Record<string, unknown>)[source.key];
}
