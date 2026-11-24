// Runs one find over a document: what the reader typed, the matches the worker search found for it, and
// the match in view. A view makes its own; a host showing several views of one document makes one
// and hands it to each, so they mark the same matches and follow the same one.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type {
	ValueHit,
	ValuePlace
} from '@arbitrary-ui/core/infer/value-search';
import { untrack } from 'svelte';
import type { DocSource } from './doc-source';
import { wrapIndex } from './clamp';
import { ValueSearch } from './value-search.svelte';

/** Sets how long typing pauses before the search starts over. */
const PAUSE_MS = 150;

/**
 * Words a find's progress as every box says it: "Searching…", "No matches", "12 matches" while none
 * is selected, "3 of 12" once one is. `at` counts from 0.
 */
export function findStatus({
	searching,
	stopped = false,
	total,
	at,
	format = String
}: {
	searching: boolean;
	/** Says the reader stopped the search: `total` counts what it found until then. */
	stopped?: boolean;
	total: number;
	at: number | undefined;
	format?: (n: number) => string;
}): string {
	const n = format(total);
	if (searching) return t('find.searching', { n });
	if (stopped && at === undefined)
		return t('find.stopped', { count: total, n });
	if (!total) return t('find.noMatches');
	if (at === undefined) return t('find.count', { count: total, n });
	return t('find.matchAt', { at: format(at + 1), n });
}

export interface Found {
	/** Holds the first matches, in document order (see KEEP); `total` counts them all. */
	hits: readonly ValueHit[];
	paths: Path[];
	total: number;
	/** Counts every match by its place in the document's shape. */
	places: ReadonlyMap<number, ValuePlace>;
}

export class DocumentFind {
	query = $state('');
	regex = $state(false);
	/** Holds the match in view, by its place in `found.paths`. */
	at = $state<number>();
	/** Holds the match last gone to, numbered so going to the same one again moves the views again. */
	current = $state<{ path: Path; seq: number }>();

	readonly #search: ValueSearch;
	/** Holds the query the search was last given: its hits are the last query's until typing pauses. */
	#searched = $state('');
	/** Says the reader stopped the search for the query typed; a new query clears it. */
	stopped = $state(false);

	/** Holds what the search has found so far, for the query typed; undefined with nothing typed. */
	readonly found: Found | undefined = $derived.by(() => {
		const q = this.query.trim();
		if (!q || this.#searched !== `${this.regex} ${q}`) return undefined;
		const s = this.#search;
		return {
			hits: s.hits,
			paths: s.hits.map((h) => h.path),
			total: s.total,
			places: s.places
		};
	});

	readonly searching = $derived.by(() => this.#search.searching);
	/** Explains why nothing can be found, in the reader's words. */
	readonly problem = $derived.by(() => {
		const p = this.#search.problem;
		return p && t(p === 'slow' ? 'find.slow' : 'find.invalid');
	});

	/**
	 * Is made while a component starts: its effects live as long as the component. `stallMs`: how
	 * long a regular expression may hold the worker (see ValueSearch); for specs.
	 */
	constructor(stallMs?: number) {
		this.#search = new ValueSearch(stallMs);
		$effect(() => () => this.#search.destroy());
		// Waits for typing to pause; each query starts the worker's search over.
		$effect(() => {
			const q = this.query.trim();
			const re = this.regex;
			this.at = undefined;
			this.stopped = false;
			const timer = setTimeout(
				() =>
					untrack(() => {
						this.#searched = `${re} ${q}`;
						if (q)
							this.#search.search({
								text: q,
								regex: re,
								keys: true
							});
						else this.#search.stop();
					}),
				q ? PAUSE_MS : 0
			);
			return () => clearTimeout(timer);
		});
		// The first match comes into view as soon as it is found.
		$effect(() => {
			if (this.at === undefined && this.found?.paths.length)
				untrack(() => this.go(0));
		});
	}

	/** Sets the document to search: `source` is text that parses to `value`, cheaper to hand over (see DocSource). */
	setDocument(value: unknown, source?: DocSource) {
		this.document = value;
		this.#search.setDocument(value, source);
	}

	/** Holds the document searched, for naming where its matches are. */
	document = $state.raw<unknown>();

	/** Goes to the `i`th match, past the last back to the first. */
	go(i: number) {
		const n = this.found?.paths.length;
		if (!n) return;
		this.at = wrapIndex(i, n);
		this.current = {
			path: this.found.paths[this.at],
			seq: (this.current?.seq ?? 0) + 1
		};
	}

	/** Stops the search at the reader's word: what it found so far stays, and the status says it stopped. */
	stopSearch() {
		if (!this.searching) return;
		this.#search.stop();
		this.stopped = true;
	}

	/** Steps on Enter or Shift+Enter: from no match yet, Enter goes to the first, Shift+Enter the last. */
	step(by: 1 | -1) {
		this.go((this.at ?? (by > 0 ? -1 : 0)) + by);
	}

	/** Words what was found so far, as every box says it: "3 of 12", "No matches". */
	status(format: (n: number) => string = String): string {
		const found = this.found;
		if (!found) return '';
		return findStatus({
			searching: this.searching,
			stopped: this.stopped,
			total: found.total,
			at: this.at,
			format
		});
	}
}
