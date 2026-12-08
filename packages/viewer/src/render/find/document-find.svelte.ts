// Runs one find over a document: what the reader typed, the matches the worker search found for it, and
// the match in view. A view makes its own; a host showing several views of one document makes one
// and hands it to each, so they mark the same matches and follow the same one.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type {
	ValueHit,
	ValuePlace
} from '@arbitrary-ui/core/infer/value-search';
import {
	MarkdownDoc,
	markdownSearchShape
} from '@arbitrary-ui/core/infer/markdown';
import { untrack } from 'svelte';
import type { DocSource } from '../doc-source';
import { wrapIndex } from '../clamp';
import { inBackground } from '../in-background';
import { KEEP, ValueSearch, type MoreHits } from './value-search.svelte';

/** Sets how long typing pauses before the search starts over. */
const PAUSE_MS = 150;

/**
 * Words a find's progress, the same in every box: "Searching…", "No matches", "12 matches" while none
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
	/** Holds the matches past `hits` last fetched to step to, if any (see ValueSearch.more). */
	more?: MoreHits;
}

/**
 * Holds the part of a document the views show, when it's not all of it (the select option): the value
 * to search, and how a path in it reads in the document.
 */
export interface FindScope {
	value: unknown;
	toDocument: (path: Path) => Path;
}

/** Gives a hit its path in the document, where the search ran over a part of it. */
const inDocument = (hit: ValueHit, scope: FindScope | undefined): ValueHit =>
	scope ? { ...hit, path: scope.toDocument(hit.path) } : hit;

export class DocumentFind {
	query = $state('');
	regex = $state(false);
	/** Finds each word anywhere in a value, in any order, rather than the text as typed. */
	words = $state(false);
	/** Holds the match in view, by its place among every match: past `found.hits` once stepped beyond them. */
	at = $state<number>();
	/** Says a step waits for the matches past the listed ones: steps meanwhile are dropped. */
	#fetching = false;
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
		if (!q || this.#searched !== `${this.regex} ${this.words} ${q}`)
			return undefined;
		const s = this.#search;
		const scope = this.#scope;
		const hits = scope ? s.hits.map((h) => inDocument(h, scope)) : s.hits;
		let n = 0;
		return {
			hits,
			paths: hits.map((h) => h.path),
			total: s.total,
			occurrences: s.occurrences,
			before: s.hits.map((h) => (n += h.times) - h.times),
			places: s.places,
			more: s.fetched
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
			const words = this.words;
			this.at = undefined;
			this.occurrence = 0;
			this.stopped = false;
			const timer = setTimeout(
				() =>
					untrack(() => {
						this.#searched = `${re} ${words} ${q}`;
						if (q)
							this.#search.search({
								text: q,
								regex: re,
								words,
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
	setDocument(value: unknown, source?: DocSource, scope?: FindScope) {
		this.document = value;
		this.#scope = scope;
		if (scope) this.#search.setDocument(scope.value);
		else if (value instanceof MarkdownDoc)
			this.#search.setDocument(markdownSearchShape(value));
		else this.#search.setDocument(value, source);
	}

	/** Holds the part searched, where the views show only a part of the document (FindScope). */
	#scope = $state.raw<FindScope>();

	/** Holds the document searched, for naming where its matches are. */
	document = $state.raw<unknown>();

	/** Finds the `i`th match and the occurrences before it: listed, or among those fetched past them. */
	#hit(i: number): { hit: ValueHit; before: number } | undefined {
		const found = this.found;
		if (!found) return undefined;
		if (i < found.hits.length)
			return { hit: found.hits[i], before: found.before[i] };
		const more = found.more;
		const k = i - (more?.from ?? 0);
		if (!more || k < 0 || k >= more.hits.length) return undefined;
		return {
			hit: inDocument(more.hits[k], this.#scope),
			before: more.before[k]
		};
	}

	/**
	 * Goes to the `i`th match, past the last back to the first: to its first occurrence, or with `last` to
	 * its last, as stepping back into it arrives. A match past the listed ones is fetched first, with
	 * the ones a step on would reach (or a step back, with `last`).
	 */
	go(i: number, last = false) {
		const found = this.found;
		if (!found?.hits.length || this.#fetching) return;
		const at = wrapIndex(i, found.total);
		if (this.#hit(at)) {
			this.#land(at, last);
			return;
		}
		this.#fetching = true;
		const was = this.at;
		const searched = this.#searched;
		inBackground(
			this.#search
				.more(last ? Math.max(0, at - KEEP + 1) : at)
				.then((more) => {
					if (this.#searched !== searched || this.at !== was) return;
					// The searcher no longer has them (its worker ended): round the listed ones, as stepping did.
					if (more) this.#land(at, last);
					else this.#land(last ? found.hits.length - 1 : 0, last);
				})
				.finally(() => (this.#fetching = false))
		);
	}

	#land(at: number, last: boolean) {
		this.at = at;
		this.#goTo(last ? this.#hit(at)!.hit.times - 1 : 0);
	}

	/** Goes to occurrence `k` of the match in view. */
	#goTo(k: number) {
		const hit = this.at === undefined ? undefined : this.#hit(this.at);
		if (!hit) return;
		this.occurrence = k;
		this.current = {
			path: hit.hit.path,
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
		if (k >= 0 && k < (this.#hit(this.at)?.hit.times ?? 0)) this.#goTo(k);
		else this.go(this.at + by, by < 0);
	}

	/** Words what was found so far, the same in every box: "3 of 17", "No matches", counting occurrences. */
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
					: (this.#hit(this.at)?.before ?? 0) + this.occurrence,
			format
		});
	}
}
