// Runs one find over a document: what the reader typed, the matches the worker search found for it, and
// the match in view. A view makes its own; a host showing several views of one document makes one
// and hands it to each, so they mark the same matches and follow the same one.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type {
	ValueHit,
	ValuePlace
} from '@arbitrary-ui/core/infer/value-search';
import {
	MarkdownDoc,
	markdownSearchShape
} from '@arbitrary-ui/core/infer/markdown';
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
	/** Counts every occurrence in every match: the steps a find makes, "3 of 17". */
	occurrences: number;
	/** Counts, per hit, the occurrences in the hits before it: where its first is among all. */
	before: number[];
	/** Counts every match by its place in the document's shape. */
	places: ReadonlyMap<number, ValuePlace>;
}

export class DocumentFind {
	query = $state('');
	regex = $state(false);
	/** Holds the match in view, by its place in `found.paths`. */
	at = $state<number>();
	/** Holds which occurrence in that match is in view, from 0: a value can hold the words several times. */
	occurrence = $state(0);
	/**
	 * Holds the match last gone to and the occurrence in it, numbered so going to the same one again
	 * moves the views again.
	 */
	current = $state<{ path: Path; occurrence: number; seq: number }>();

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
		let n = 0;
		return {
			hits: s.hits,
			paths: s.hits.map((h) => h.path),
			total: s.total,
			occurrences: s.occurrences,
			before: s.hits.map((h) => (n += h.times) - h.times),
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
			this.occurrence = 0;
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

	/**
	 * Sets the document to search: `source` is text that parses to `value`, cheaper to hand over (see
	 * DocSource). A markdown file is searched element by element (markdownSearchShape), so a match
	 * names the paragraph or list it is in, not the run of text between two tables.
	 */
	setDocument(value: unknown, source?: DocSource) {
		this.document = value;
		if (value instanceof MarkdownDoc)
			this.#search.setDocument(markdownSearchShape(value));
		else this.#search.setDocument(value, source);
	}

	/** Holds the document searched, for naming where its matches are. */
	document = $state.raw<unknown>();

	/**
	 * Goes to the `i`th match, past the last back to the first: to its first occurrence, or with `last` to
	 * its last, as stepping back into it arrives.
	 */
	go(i: number, last = false) {
		const n = this.found?.paths.length;
		if (!n) return;
		this.at = wrapIndex(i, n);
		this.#goTo(last ? this.found.hits[this.at].times - 1 : 0);
	}

	/** Goes to occurrence `k` of the match in view. */
	#goTo(k: number) {
		const found = this.found;
		if (!found || this.at === undefined) return;
		this.occurrence = k;
		this.current = {
			path: found.paths[this.at],
			occurrence: k,
			seq: (this.current?.seq ?? 0) + 1
		};
	}

	/** Stops the search at the reader's word: what it found so far stays, and the status says it stopped. */
	stopSearch() {
		if (!this.searching) return;
		this.#search.stop();
		this.stopped = true;
	}

	/**
	 * Steps on Enter or Shift+Enter, an occurrence at a time: through the match in view, then on to the
	 * next match's first or the one before's last. From no match yet, Enter goes to the first,
	 * Shift+Enter the last.
	 */
	step(by: 1 | -1) {
		const found = this.found;
		if (!found?.hits.length) return;
		if (this.at === undefined) {
			this.go(by > 0 ? 0 : -1, by < 0);
			return;
		}
		const k = this.occurrence + by;
		if (k >= 0 && k < found.hits[this.at].times) this.#goTo(k);
		else this.go(this.at + by, by < 0);
	}

	/** Words what was found so far, as every box says it: "3 of 17", "No matches", counting occurrences. */
	status(format: (n: number) => string = String): string {
		const found = this.found;
		if (!found) return '';
		return findStatus({
			searching: this.searching,
			stopped: this.stopped,
			total: found.occurrences,
			at:
				this.at === undefined
					? undefined
					: (found.before[this.at] ?? 0) + this.occurrence,
			format
		});
	}
}
