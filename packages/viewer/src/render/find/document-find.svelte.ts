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
import { tick, untrack } from 'svelte';
import { HiddenMatches, type HiddenBy } from './hidden-matches.svelte';
import type { ShownBy } from '@arbitrary-ui/core/infer/shown-texts';
import type { EmbeddedFile } from './embedded-files.svelte';
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { DocSource } from '../doc-source';
import { wrapIndex } from '../clamp';
import { inBackground } from '../in-background';
import { KEEP, ValueSearch, type MoreHits } from './value-search.svelte';

/** Sets how long typing pauses before the search starts over. */
const PAUSE_MS = 150;

/**
 * Words a find's progress, the same in every box: "Searching…", "No matches", "12 matches" while none
 * is selected, "3 of 12" once one is. `at` counts from 0. With some hidden, `at` counts among the
 * ones on show, "1 of 2, 1 hidden", and with every one hidden there is no position: "3 matches, all
 * hidden".
 */
export function findStatus({
	searching,
	stopped = false,
	total,
	at,
	hidden = 0,
	format = String
}: {
	searching: boolean;
	/** Says the reader stopped the search: `total` counts what it found until then. */
	stopped?: boolean;
	total: number;
	/** Places the match in view among those on show; undefined with none in view. */
	at: number | undefined;
	/** Counts the matches among `total` that a table's filter or search hides, which steps pass over. */
	hidden?: number;
	format?: (n: number) => string;
}): string {
	const n = format(total);
	if (searching) return t('find.searching', { n });
	if (stopped && at === undefined)
		return t('find.stopped', { count: total, n });
	if (!total) return t('find.noMatches');
	if (!hidden)
		return at === undefined
			? t('find.count', { count: total, n })
			: t('find.matchAt', { at: format(at + 1), n });
	if (hidden >= total) return t('find.allHidden', { count: total, n });
	if (at === undefined)
		return t('find.countHidden', { count: total, n, hidden: format(hidden) });
	return t('find.matchAtHidden', {
		at: format(at + 1),
		n: format(total - hidden),
		hidden: format(hidden)
	});
}

export interface Found {
	/** Holds the matches listed, in document order (see ValueSearch.found); `total` counts them all. */
	hits: readonly ValueHit[];
	/** Holds, per listed match, its place among every match: what `at`, `hidden` and `pick` go by. */
	listed: readonly number[];
	/** Holds the values to mark: each matched value, or each value of a matched row holding a word. */
	paths: Path[];
	/**
	 * Says a match is a row holding each word anywhere (ValueHit.parts): the count and the position go
	 * by match, not by the steps through each.
	 */
	byRow: boolean;
	total: number;
	/** Counts every occurrence in every match: the steps a find makes, "3 of 17". */
	occurrences: number;
	/** Counts, per hit, the occurrences in the matches before it, listed or not: where its first is among all. */
	before: readonly number[];
	/** Counts every match by its place in the document's shape. */
	places: ReadonlyMap<number, ValuePlace>;
	/** Holds the matches `hits` leaves out last fetched to step to, if any (see ValueSearch.more). */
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

/** Holds what a find searches of a document: its values as the views show them, masks applied. */
export interface Searchable {
	value: unknown;
	/** Tells whether masks cover any of its values, for the find to say that it sees only their masks. */
	masks: () => boolean;
	/** Holds the part searched, where the views show only that. */
	scope?: FindScope;
	/** Holds text that parses to `value`, cheaper to hand to the worker (see DocSource). */
	source?: DocSource;
}

/** Gives a hit its path in the document, and its parts theirs, where the search ran over a part of it. */
const inDocument = (hit: ValueHit, scope: FindScope | undefined): ValueHit =>
	scope
		? {
				...hit,
				path: scope.toDocument(hit.path),
				parts: hit.parts?.map(scope.toDocument)
			}
		: hit;

/** Returns the value a hit's `k`th step goes to: one of a row's values holding the words, or the value matched. */
const stepPath = (hit: ValueHit, k: number): Path =>
	hit.parts?.[Math.min(k, hit.parts.length - 1)] ?? hit.path;

export class DocumentFind {
	query = $state('');
	regex = $state(false);
	/** Finds rows holding each word in any of their values (ValueList.unitOf), rather than the text as typed in one value. */
	words = $state(false);
	/** Holds the match in view, by its place among every match: among those not listed too (see Found.listed). */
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

	/** Holds the files each view shows inside the markdown document searched (showEmbeds). */
	#embedLists = $state.raw<(readonly EmbeddedFile[])[]>([]);
	/** Holds those files once each, by the place it shows at. */
	readonly #embeds: ReadonlyMap<string, EmbeddedFile> = $derived.by(
		// Made whole each time and only read: the derived is what changes.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		() => new Map(this.#embedLists.flat().map((e) => [stringify(e.path), e]))
	);
	/**
	 * Holds the match in view while the document is searched again with a file read since: the one it was,
	 * found again by its path, so the views stay where they are.
	 */
	#keep = $state.raw<{
		path: Path;
		key?: true;
		occurrence: number;
		at: number;
	}>();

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
		const { listed, before } = s.found;
		const hits = scope
			? s.found.hits.map((h) => inDocument(h, scope))
			: s.found.hits;
		return {
			hits,
			listed,
			paths: hits.flatMap((h) => h.parts ?? [h.path]),
			byRow: this.words && !this.regex,
			total: s.total,
			occurrences: s.occurrences,
			before,
			places: s.places,
			more: s.fetched
		};
	});

	/**
	 * Holds the views that say which matches a table's filter or search hides: each view showing the
	 * document adds itself (Preview), a match's path read as that view shows it.
	 */
	readonly hiding = new HiddenMatches();
	/** Holds the hidden match the reader picked from the list, offered to show by clearing what hides it. */
	offered = $state<number>();

	/** Holds, by their place among every match, the listed ones a table's filter or search hides; of the others, none is counted. */
	readonly hidden: ReadonlyMap<number, HiddenBy> = $derived.by(() => {
		const { hits, listed } = this.found ?? { hits: [], listed: [] };
		// Made whole each time and only read: the derived is what changes.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		return new Map(
			hits.flatMap((h, i) => {
				const by = this.hiding.hiddenBy(stepPath(h, 0));
				return by ? [[listed[i], by] as const] : [];
			})
		);
	});

	/** Finds where the listed matches stand in the list, by their place among every match. */
	readonly #listedAt: ReadonlyMap<number, number> = $derived.by(
		// Made whole each time and only read: the derived is what changes.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		() => new Map(this.found?.listed.map((at, k) => [at, k]))
	);

	/** Tells whether the `i`th match is hidden: listed, or among those fetched. */
	#isHidden(i: number): boolean {
		if (this.#listedAt.has(i)) return this.hidden.has(i);
		const hit = this.#hit(i);
		return !!hit && !!this.hiding.hiddenBy(stepPath(hit.hit, 0));
	}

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
			this.#keep = undefined;
			this.offered = undefined;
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
			if (this.at === undefined && !this.#keep && this.found?.paths.length)
				untrack(() => this.go(0));
		});
		// A file read into the page is searched too, from then on.
		$effect(() => {
			const embeds = this.#embeds;
			untrack(() => this.#searchEmbeds(embeds));
		});
		$effect(() => {
			const { found, searching } = this;
			if (this.#keep) untrack(() => this.#findKept(found, searching));
		});
	}

	/**
	 * Sets the document to search: `source` is text that parses to `value`, cheaper to hand over (see
	 * DocSource). A markdown file is searched element by element (markdownSearchShape), so a match
	 * names the paragraph or list it is in, not the run of text between two tables. `masks` as in Searchable:
	 * `value` comes masked, as a match alone would tell what a mask hides.
	 */
	setDocument(
		value: unknown,
		source?: DocSource,
		scope?: FindScope,
		masks?: () => boolean
	) {
		this.document = value;
		this.#scope = scope;
		this.#masks = masks;
		if (scope) this.#search.setDocument(scope.value);
		else if (value instanceof MarkdownDoc) this.#setMarkdown(value);
		else this.#search.setDocument(value, source);
	}

	#masks = $state.raw<() => boolean>();
	/**
	 * Says that only masks are searched of masked values: whatever was found, once something is typed. Said only
	 * when nothing matches, or fewer than the file holds, it would tell that a masked value does.
	 */
	readonly maskedNote = $derived.by(() => {
		if (!this.query.trim()) return undefined;
		const masks =
			this.#masks?.() || [...this.#embeds.values()].some((e) => e.masks());
		return masks ? t('find.masked') : undefined;
	});

	/** Holds the files the document was last searched with. */
	#searchedEmbeds?: ReadonlyMap<string, EmbeddedFile>;

	#setMarkdown(doc: MarkdownDoc) {
		this.#searchedEmbeds = this.#embeds;
		// Handed to the search as it is, never drawn from.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const files = new Map<number, EmbeddedFile>();
		for (const e of this.#embeds.values()) {
			const i = Number(e.path[1]);
			const block = doc.blocks[i];
			// A document read again may hold another block there until the views show it.
			if (block?.kind === 'embed' && block.path === e.file) files.set(i, e);
		}
		this.#search.setDocument(markdownSearchShape(doc, files));
	}

	/**
	 * Adds the files a view shows inside the markdown document: their values are searched as the document's
	 * own, at the places they show. Returns what takes them out again.
	 */
	showEmbeds(files: readonly EmbeddedFile[]): () => void {
		this.#embedLists = [...this.#embedLists, files];
		return () =>
			(this.#embedLists = this.#embedLists.filter((l) => l !== files));
	}

	/** Finds the embedded file a match is in: under its value, or the whole block of one matched by its words. */
	embedAt({ path, parts }: Pick<ValueHit, 'path' | 'parts'>) {
		const at = path.length === 2 ? (parts?.at(-1) ?? path) : path;
		return at[2] === 'value'
			? this.#embeds.get(stringify(at.slice(0, 3)))
			: undefined;
	}

	#searchEmbeds(embeds: ReadonlyMap<string, EmbeddedFile>) {
		const { document } = this;
		if (this.#scope || !(document instanceof MarkdownDoc)) return;
		const last = this.#searchedEmbeds;
		if (
			embeds.size === (last?.size ?? 0)
			&& [...embeds].every(([at, e]) => last?.get(at)?.value === e.value)
		)
			return;
		const inView = this.at === undefined ? undefined : this.#hit(this.at)?.hit;
		if (inView)
			this.#keep = {
				path: inView.path,
				key: inView.key,
				occurrence: this.occurrence,
				at: this.at!
			};
		this.at = undefined;
		this.offered = undefined;
		this.#setMarkdown(document);
	}

	/** Finds the match kept in view among those found again; one that is gone, or past the ones listed, leaves its position. */
	#findKept(found: Found | undefined, searching: boolean) {
		const keep = this.#keep!;
		const at = stringify(keep.path);
		const k =
			found?.hits.findIndex(
				(h) => h.key === keep.key && stringify(h.path) === at
			) ?? -1;
		if (k < 0 && searching) return;
		this.#keep = undefined;
		if (!found?.total) return;
		this.at = k < 0 ? Math.min(keep.at, found.total - 1) : found.listed[k];
		this.occurrence = k < 0 ? 0 : keep.occurrence;
	}

	/**
	 * Sets how the document's values show, from the preview that shows them: a match is then of what
	 * can be read there too, beside the value as written. The same again changes nothing.
	 */
	setShownBy(by: ShownBy) {
		this.#search.setShownBy(by);
	}

	/** Holds the part searched, where the views show only a part of the document (FindScope). */
	#scope = $state.raw<FindScope>();

	/** Holds the document searched, for naming where its matches are. */
	document = $state.raw<unknown>();

	/** Finds the `i`th match and the occurrences before it: listed, or among those fetched. */
	#hit(i: number): { hit: ValueHit; before: number } | undefined {
		const found = this.found;
		if (!found) return undefined;
		const at = this.#listedAt.get(i);
		if (at !== undefined)
			return { hit: found.hits[at], before: found.before[at] };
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
	 * its last, as stepping back into it arrives. A match a table's filter or search hides is passed
	 * over, on in the direction of the step; with every match hidden, it stays. A match that isn't
	 * listed is fetched first, with the ones a step on would reach (or a step back, with `last`).
	 */
	go(i: number, last = false) {
		const found = this.found;
		if (!found?.hits.length || this.#fetching) return;
		let at = wrapIndex(i, found.total);
		for (let n = 0; this.#hit(at) && this.#isHidden(at); n++) {
			if (n >= found.total) return;
			at = wrapIndex(at + (last ? -1 : 1), found.total);
		}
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
					else this.#land(last ? found.listed.at(-1)! : 0, last);
				})
				.finally(() => (this.#fetching = false))
		);
	}

	#land(at: number, last: boolean) {
		this.#keep = undefined;
		this.at = at;
		this.offered = undefined;
		this.#goTo(last ? this.#hit(at)!.hit.times - 1 : 0);
	}

	/**
	 * Goes to a match as the reader picked it from the list, `i` its place among every match. One a table's filter or search
	 * hides is only marked as picked and offered (`offered`): the filter is part of the view the reader
	 * set, so it is never cleared unasked.
	 */
	pick(i: number) {
		if (!this.hidden.has(i)) {
			this.go(i);
			return;
		}
		this.#keep = undefined;
		this.at = i;
		this.occurrence = 0;
		this.offered = i;
	}

	/**
	 * Clears what hides the offered match, as the reader asked, and goes to it once it shows. Hidden by
	 * something else as well (a search and a filter), that is offered next.
	 */
	async showOffered() {
		const i = this.offered;
		const by = i === undefined ? undefined : this.hidden.get(i);
		if (i === undefined || !by) return;
		this.hiding.show(stepPath(this.#hit(i)!.hit, 0), by);
		await tick();
		if (this.offered !== i || this.hidden.has(i)) return;
		this.#land(i, false);
	}

	/** Goes to occurrence `k` of the match in view: a row's `k`th value holding a word, the first occurrence in it. */
	#goTo(k: number) {
		const hit = this.at === undefined ? undefined : this.#hit(this.at);
		if (!hit) return;
		this.occurrence = k;
		this.current = {
			path: stepPath(hit.hit, k),
			occurrence: hit.hit.parts ? 0 : k,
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
		if (this.#keep) return;
		if (this.at === undefined) {
			this.go(by > 0 ? 0 : -1, by < 0);
			return;
		}
		const k = this.occurrence + by;
		if (
			k >= 0
			&& k < (this.#hit(this.at)?.hit.times ?? 0)
			&& !this.#isHidden(this.at)
		)
			this.#goTo(k);
		else this.go(this.at + by, by < 0);
	}

	/**
	 * Words what was found so far, the same in every box: "3 of 17", "No matches", counting occurrences,
	 * or matching rows for each word anywhere.
	 */
	status(format: (n: number) => string = String): string {
		const found = this.found;
		if (!found) return '';
		const at = this.at;
		const byRow = found.byRow;
		// Counted as the total is; a position counts the ones on show before it.
		const hiddenTimes = (upTo: number) =>
			[...this.hidden.keys()]
				.filter((i) => i < upTo)
				.reduce((sum, i) => sum + (byRow ? 1 : this.#hit(i)!.hit.times), 0);
		const position = (i: number) =>
			byRow
				? i - hiddenTimes(i)
				: (this.#hit(i)?.before ?? 0) - hiddenTimes(i) + this.occurrence;
		return findStatus({
			searching: this.searching,
			stopped: this.stopped,
			total: byRow ? found.total : found.occurrences,
			at: at === undefined || this.#isHidden(at) ? undefined : position(at),
			hidden: hiddenTimes(Infinity),
			format
		});
	}
}
