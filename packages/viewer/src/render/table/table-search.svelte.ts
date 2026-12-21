// Runs a table's search as the page does: the index (core's search.ts) built a slice at a time,
// yielding to the browser between slices, so a million rows never hold the page. Matches stream
// in as rows are indexed; a small table is done within the first slice.
import { fold } from '@arbitrary-ui/core/infer/fold';
import {
	searchIndex,
	type NestedOptions
} from '@arbitrary-ui/core/infer/search';
import type { Row } from '@arbitrary-ui/core/infer/shape';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { inBackground } from '../in-background';

/** Limits the work between two chances for the page to paint and take input. */
const SLICE_MS = 8;
/** Limits how often streamed matches reach the table, at most this often: each new list re-sorts and redraws it. */
const PUBLISH_MS = 250;

/**
 * Hands control back to the browser until it has nothing more pressing: a background task, so timers, a
 * worker's answer and the rest of the page go first. Not scheduler.yield, whose continuation
 * goes ahead of them and holds them off until the whole search is built.
 */
const yieldToPage = (): Promise<void> => {
	const scheduler = (
		globalThis as {
			scheduler?: {
				postTask?: (f: () => void, o: { priority: string }) => Promise<void>;
			};
		}
	).scheduler;
	return scheduler?.postTask
		? scheduler.postTask(() => {}, { priority: 'background' })
		: new Promise((r) => setTimeout(r));
};

const within = (ms: number) => {
	const end = performance.now() + ms;
	return () => performance.now() >= end;
};

export interface Searched {
	/** Holds the matching rows, as far as the search has got. */
	rows: Row[];
	/** Holds 0..1 while the search is still going through the rows; undefined once it has them all. */
	progress?: number;
	/** Holds how far the search had got, 0..1, when the reader stopped it; `rows` are what it found until then. */
	stopped?: number;
}

interface Run extends Searched {
	id: number;
	rows: Row[];
	of: Row[];
	columns: string[];
	query: string;
	o: FormatOptions | undefined;
	options: ReadonlyMap<string, FieldOptions | undefined> | undefined;
	nested: NestedOptions | undefined;
}

export class TableSearch {
	/** Holds what the slices after the first found: read by `results`, so the table follows them. */
	#published = $state.raw<Searched & { id: number }>();
	/** Holds the search under way; plain, not state: `results` sets it while a $derived reads it. */
	#run?: Run;
	#id = 0;
	/** Ends the search under way, keeping what it found; unset once it has finished. */
	#halt?: () => void;

	/**
	 * Returns the rows matching `query`, for a $derived: the first slice now, so the table never
	 * draws without them; the rest after, a slice at a time. Same arguments, same search.
	 */
	results(
		rows: Row[],
		columns: string[],
		query: string,
		o: FormatOptions | undefined,
		/** Gives each column's options, as the table shows it with them. */
		options?: ReadonlyMap<string, FieldOptions | undefined>,
		/** Gives the options of the values inside its nested cells. */
		nested?: NestedOptions
	): Searched {
		if (!fold(query).trim()) {
			this.#run = undefined;
			this.#halt = undefined;
			return { rows };
		}
		const r = this.#run;
		if (
			!r
			|| r.of !== rows
			|| r.query !== query
			|| r.o !== o
			|| r.options !== options
			|| r.nested !== nested
			|| r.columns.join('\u0000') !== columns.join('\u0000')
		)
			this.#start(rows, columns, query, o, options, nested);
		const run = this.#run!;
		const p = this.#published;
		return p?.id === run.id ? p : run;
	}

	#start(
		rows: Row[],
		columns: string[],
		query: string,
		o: FormatOptions | undefined,
		options: ReadonlyMap<string, FieldOptions | undefined> | undefined,
		nested: NestedOptions | undefined
	) {
		const id = ++this.#id;
		const index = searchIndex(rows, columns, o, options, nested);
		const matcher = index.matcher(query);
		// One slice: index what's left within it, then test what's indexed within another.
		const slice = () => {
			if (!index.done) index.step(within(SLICE_MS));
			matcher.advance(within(SLICE_MS));
			return index.done && matcher.caughtUp;
		};
		const finished = slice();
		const first = matcher.rows();
		this.#run = {
			id,
			of: rows,
			columns,
			query,
			o,
			options,
			nested,
			rows: first,
			progress: finished ? undefined : matcher.progress
		};
		this.#halt = undefined;
		if (finished) return;
		this.#halt = () => {
			this.#id++;
			this.#halt = undefined;
			this.#published = {
				id,
				rows: matcher.rows(),
				stopped: matcher.progress
			};
		};
		inBackground(
			(async () => {
				let published = performance.now();
				let rawWasSeen = matcher.rawSeen;
				for (;;) {
					await yieldToPage();
					if (id !== this.#id) return;
					const done = slice();
					if (done) break;
					// Every raw match at once when they're all tested; then now and then as shown text adds some.
					const rawEnded = matcher.rawSeen && !rawWasSeen;
					rawWasSeen = matcher.rawSeen;
					// Progress too only now and then: each publish redraws the table, which costs more than a slice.
					if (rawEnded || performance.now() - published >= PUBLISH_MS) {
						this.#published = {
							id,
							rows: matcher.rows(),
							progress: matcher.progress
						};
						published = performance.now();
					}
				}
				this.#halt = undefined;
				this.#published = { id, rows: matcher.rows() };
			})()
		);
	}

	/**
	 * Stops the search under way at the reader's word: the rows it found so far stay, marked as
	 * stopped. The same query stays stopped; another one starts over.
	 */
	halt() {
		this.#halt?.();
	}

	/** Stops a search still running: the table is gone. */
	stop() {
		this.#id++;
		this.#halt = undefined;
	}
}
