// One find over a document: what the reader typed, the matches the worker search found for it, and
// the match in view. A view makes its own; a host showing several views of one document makes one
// and hands it to each, so they mark the same matches and follow the same one.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import { untrack } from 'svelte';
import { ValueSearch } from './value-search.svelte';

/** How long typing pauses before the search starts over. */
const PAUSE_MS = 150;

export class DocumentFind {
	query = $state('');
	regex = $state(false);
	/** The match in view, by its place in `found.paths`. */
	at = $state<number>();
	/** The match last gone to, numbered so going to the same one again moves the views again. */
	current = $state<{ path: Path; seq: number }>();

	readonly #search = new ValueSearch();
	/** The query the search was last given: its hits are the last query's until typing pauses. */
	#searched = $state('');

	/** What the search has found so far, for the query typed; undefined with nothing typed. */
	readonly found = $derived(
		this.query.trim() && this.#searched === `${this.regex} ${this.query.trim()}`
			? {
					paths: this.#search.hits.map((h) => h.path),
					total: this.#search.total
				}
			: undefined
	);
	readonly searching = $derived(this.#search.searching);
	/** Why nothing can be found, in the reader's words. */
	readonly problem = $derived(
		this.#search.problem
			&& t(this.#search.problem === 'slow' ? 'find.slow' : 'find.invalid')
	);

	/** Made while a component starts: its effects live as long as the component. */
	constructor() {
		$effect(() => () => this.#search.destroy());
		// Waits for typing to pause; each query starts the worker's search over.
		$effect(() => {
			const q = this.query.trim();
			const re = this.regex;
			this.at = undefined;
			const timer = setTimeout(
				() =>
					untrack(() => {
						this.#searched = `${re} ${q}`;
						this.#search.search({ text: q, regex: re, keys: true });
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

	setDocument(value: unknown) {
		this.#search.setDocument(value);
	}

	/** Goes to the `i`th match, past the last back to the first. */
	go(i: number) {
		const n = this.found?.paths.length;
		if (!n) return;
		this.at = ((i % n) + n) % n;
		this.current = {
			path: this.found.paths[this.at],
			seq: (this.current?.seq ?? 0) + 1
		};
	}

	/** Enter, Shift+Enter: from no match yet, Enter goes to the first, Shift+Enter the last. */
	step(by: 1 | -1) {
		this.go((this.at ?? (by > 0 ? -1 : 0)) + by);
	}

	/** What was found so far, as the box says it: "3 of 12", "No matches". */
	status(format: (n: number) => string = String): string {
		const found = this.found;
		if (!found) return '';
		if (this.searching)
			return t('outline.searching', { n: format(found.total) });
		if (!found.total) return t('outline.noMatches');
		return t('outline.matchAt', {
			at: format((this.at ?? 0) + 1),
			n: format(found.total)
		});
	}
}
