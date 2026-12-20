// Searches every value of a document, wherever it sits. The values are collected once into
// flat arrays (each one's text, and where it sits as its parent and key), then scanned on each
// search, with no index: on 900,000 values a scan takes 12 to 35 ms (scripts/measure-search.ts),
// and an index would do nothing for a regular expression. Collecting and scanning run a slice at
// a time, so the first hits show while the rest of a large document is still being read.
import { isBranch, leafText } from './find';
import { losesDigits, writtenIn } from './values/written-digits';
import { fold, hasEveryWord, queryWords } from './fold';
import type { Path } from './aui';

/** Names the field of each markdown block that holds what the reader sees; a text block's is `text`. */
const MARKDOWN_BLOCK_VALUE: Record<string, string> = {
	table: 'rows',
	data: 'value'
};

/**
 * Tells whether a value is a markdown file (`MarkdownDoc`), or its copy in a worker, which keeps no class: by its two
 * fields, so the search doesn't load the markdown parser.
 */
const isMarkdownShaped = (v: unknown): boolean =>
	isBranch(v)
	&& !Array.isArray(v)
	&& Object.keys(v).length === 2
	&& 'frontMatter' in v
	&& Array.isArray((v as { blocks?: unknown }).blocks);

/** Describes what the reader looks for: every word of `text`, case and accents aside, or a regular expression. */
export interface ValueQuery {
	text: string;
	regex?: boolean;
	/** Finds each word anywhere in a value, in any order, rather than the text as typed. */
	words?: boolean;
	/** Makes field names match too, not only values. */
	keys?: boolean;
}

export interface ValueHit {
	path: Path;
	/** Marks a match that is a field's name, the last key of `path`, its first occurrence; `count` says how many rows have it. */
	key?: true;
	count?: number;
	/** Holds the value's text, or the part of a long one around its first match. */
	text: string;
	/** Counts the matches in the whole value: the steps a find makes through it. */
	times: number;
	/** Locates the matches in `text`, as [start, end). */
	ranges: [number, number][];
	/** `text` starts after the value's start, or ends before its end. */
	cutStart: boolean;
	cutEnd: boolean;
}

/** Describes a field at one place in the document's shape: its name, its first occurrence, how many there are. */
export interface ValueField {
	name: string;
	/** Locates where it first occurs, as ValueList walked it. */
	entry: number;
	count: number;
	/** Gives its place in the shape (see ValuePlace). */
	place: number;
}

/**
 * Counts the matches at one place in the document's shape (`$[].city`, however many rows): where a view
 * that draws the shape, not each row, counts them. Every match counts, the ones past `keep` too.
 */
export interface ValuePlace {
	place: number;
	/** Holds the first match's path there. */
	path: Path;
	count: number;
}

/** Collects every value a document holds, as text, a slice at a time in document order. */
export class ValueList {
	/** Holds every branch and value walked: its parent's place in these two, and its key there. */
	readonly #parent: number[] = [];
	readonly #key: (string | number)[] = [];
	/** Holds, per value, its place in #parent and #key, its text, and its text folded once searched. */
	readonly #entry: number[] = [];
	readonly texts: string[] = [];
	readonly #folded: (string | undefined)[] = [];
	/**
	 * Lists each field once per place in the document's shape (`$[].city`, however many rows), with its
	 * first occurrence and how many there are: a key search matches the field, not each row.
	 */
	readonly fields: ValueField[] = [];
	/** Holds, per walked entry, its place in the shape; per place, its children's and its field. */
	readonly #shape: number[] = [];
	readonly #named: Map<string, number>[] = [new Map()];
	readonly #listed: number[] = [-1];
	readonly #fieldOf: number[] = [-1];
	/** Holds what's left to walk, as three stacks: an object per entry costs a third more. */
	readonly #todo: unknown[];
	readonly #todoParent: number[] = [-1];
	readonly #todoKey: (string | number)[] = [''];
	/** Field names are entries too, each before its value. */
	readonly keys: boolean;
	/**
	 * Marks a markdown file: the reader sees its front matter, its text blocks' text and its tables'
	 * rows, not how it keeps them (a block's kind, a table's column names, its cells again as
	 * markdown keyed by their text). Per walked entry, its depth and whether it's in the front
	 * matter, to tell the two apart; only collected for a markdown file.
	 */
	readonly #markdown: boolean;
	readonly #root: unknown;
	readonly #depth: number[] = [];
	readonly #inFront: boolean[] = [];

	constructor(root: unknown, keys = false) {
		this.#todo = [root];
		this.#root = root;
		this.keys = keys;
		this.#markdown = isMarkdownShaped(root);
	}

	/** Finds, for a markdown file, where `at` sits: kept structure (`kept`), and a block whose fields are hidden. */
	#markdownPart(at: number, parent: number, key: string | number) {
		const depth = parent === -1 ? 0 : this.#depth[parent] + 1;
		const front =
			parent !== -1
			&& (this.#inFront[parent] || (parent === 0 && key === 'frontMatter'));
		this.#depth[at] = depth;
		this.#inFront[at] = front;
		return {
			kept: front ? depth === 1 : depth <= 3,
			block: !front && depth === 2
		};
	}

	get done() {
		return !this.#todo.length;
	}

	/** Counts the values collected so far. */
	get size() {
		return this.texts.length;
	}

	/** Walks on for up to `limit` entries, or until `stop()` (asked every 1024); true once all are in. */
	grow(stop: () => boolean = () => false, limit = Infinity): boolean {
		const todo = this.#todo;
		const todoParent = this.#todoParent;
		const todoKey = this.#todoKey;
		for (let n = 0; todo.length && n < limit; n++) {
			if ((n & 1023) === 1023 && stop()) break;
			const value = todo.pop();
			const parent = todoParent.pop()!;
			const key = todoKey.pop()!;
			const at = this.#parent.length;
			this.#parent.push(parent);
			this.#key.push(key);
			const md = this.#markdown
				? this.#markdownPart(at, parent, key)
				: undefined;
			if (this.keys) this.#place(at, parent, key, md?.kept);
			if (!isBranch(value)) {
				// An empty front matter is no value the reader sees.
				if (md?.kept && key === 'frontMatter') continue;
				const text = leafText(value);
				if (text !== undefined) {
					this.#entry.push(at);
					this.texts.push(text);
					this.#folded.push(undefined);
				}
				continue;
			}
			// A number whose digits a double doesn't hold is searched as written: its digits go on as text.
			const written = writtenIn(value);
			// Pushed last first, so they come off the stack in the document's order.
			if (Array.isArray(value))
				for (let i = value.length - 1; i >= 0; i--) {
					todo.push(written?.get(String(i)) ?? value[i]);
					todoParent.push(at);
					todoKey.push(i);
				}
			else {
				const keys = md?.block
					? [MARKDOWN_BLOCK_VALUE[(value as { kind: string }).kind] ?? 'text']
					: Object.keys(value);
				for (let i = keys.length - 1; i >= 0; i--) {
					todo.push(
						written?.get(keys[i]) ?? (value as Record<string, unknown>)[keys[i]]
					);
					todoParent.push(at);
					todoKey.push(keys[i]);
				}
			}
		}
		return this.done;
	}

	/**
	 * Finds where the walked entry `at` sits in the document's shape, and counts its field. A `kept`
	 * key (a markdown file's own structure) has its place but is no field to find.
	 */
	#place(at: number, parent: number, key: string | number, kept = false) {
		if (parent === -1) {
			this.#shape.push(0);
			return;
		}
		const up = this.#shape[parent];
		let place: number | undefined;
		if (typeof key === 'number') {
			place = this.#listed[up];
			if (place === -1) place = this.#listed[up] = this.#newPlace(-1);
		} else if (kept) {
			place = this.#named[up].get(key);
			if (place === undefined) {
				place = this.#newPlace(-1);
				this.#named[up].set(key, place);
			}
		} else {
			place = this.#named[up].get(key);
			if (place === undefined) {
				place = this.#newPlace(this.fields.length);
				this.fields.push({
					name: key,
					entry: at,
					count: 0,
					place
				});
				this.#named[up].set(key, place);
			}
			this.fields[this.#fieldOf[place]].count++;
		}
		this.#shape.push(place);
	}

	#newPlace(field: number): number {
		this.#named.push(new Map());
		this.#listed.push(-1);
		this.#fieldOf.push(field);
		return this.#fieldOf.length - 1;
	}

	/** Returns the value's text as search compares it; folded on first use, as a regular expression never needs it. */
	folded(i: number): string {
		return (this.#folded[i] ??= fold(this.texts[i]));
	}

	path(i: number): Path {
		return this.pathOf(this.#entry[i]);
	}

	/** Tells whether the value at `i` is a number: found from the root by its path, as only a few are asked. */
	isNumber(i: number): boolean {
		let at = this.#root;
		for (const k of this.path(i))
			at = isBranch(at)
				? (at as Record<string | number, unknown>)[k]
				: undefined;
		return typeof at === 'number' || typeof at === 'bigint';
	}

	/** Returns the value's place in the document's shape; collected only with `keys`. */
	placeOf(i: number): number | undefined {
		return this.#shape[this.#entry[i]];
	}

	/** Returns the path to a walked entry, a value's or a field's. */
	pathOf(entry: number): Path {
		const path: (string | number)[] = [];
		for (let e = entry; this.#parent[e] !== -1; e = this.#parent[e])
			path.push(this.#key[e]);
		return path.reverse();
	}
}

/** Holds a compiled query: whether the value at `i` matches, and where in a text. */
export interface ValueMatcher {
	test(list: ValueList, i: number): boolean;
	/** Decides whether a field's name matches; asked only when `keys`. */
	name(text: string): boolean;
	keys: boolean;
	/** Says a value is one step however often its words occur: a query of several words, found anywhere in it. */
	oneStep: boolean;
	/** Finds the matches in `text`, the first `max` of them. */
	ranges(text: string, max: number): [number, number][];
}

/**
 * Compiles the query, or returns undefined when there's nothing to look for. Throws a SyntaxError for a
 * regular expression that isn't one.
 */
export function valueMatcher(q: ValueQuery): ValueMatcher | undefined {
	if (q.regex) {
		if (!q.text) return undefined;
		// As written: case matters, as it does in every other regular expression the reader knows.
		// Unicode mode: `\p{L}` is any letter and `.` a whole character (an emoji is two code units).
		const re = new RegExp(q.text, 'u');
		const all = new RegExp(q.text, 'gu');
		return {
			test: (list, i) => re.test(list.texts[i]),
			name: (text) => re.test(text),
			keys: !!q.keys,
			oneStep: false,
			ranges(text, max) {
				const out: [number, number][] = [];
				all.lastIndex = 0;
				for (
					let m = all.exec(text);
					m && out.length < max;
					m = all.exec(text)
				) {
					if (m[0].length) out.push([m.index, m.index + m[0].length]);
					// Past an empty match by a whole character, not into the middle of an emoji.
					else
						all.lastIndex +=
							(text.codePointAt(all.lastIndex) ?? 0) > 0xffff ? 2 : 1;
				}
				return out;
			}
		};
	}
	// As a find does elsewhere, the text as typed, spaces and all; with `words`, each word anywhere in the value.
	const words = q.words
		? queryWords(q.text)
		: [fold(q.text.trim())].filter(Boolean);
	if (!words.length) return undefined;
	const [first] = words;
	// A number typed as written (`1.50`, `1e3`, `0x1F`) finds the numbers of that value, whose text is the double's.
	const same = words.length === 1 ? numberQueryText(q.text) : undefined;
	let test: ValueMatcher['test'] = (list, i) =>
		hasEveryWord(list.folded(i), words);
	if (same !== undefined)
		test = (list, i) =>
			list.folded(i).includes(first)
			|| (list.texts[i] === same && list.isNumber(i));
	else if (words.length === 1)
		test = (list, i) => list.folded(i).includes(first);
	return {
		test,
		name: (text) => hasEveryWord(fold(text), words),
		keys: !!q.keys,
		oneStep: words.length > 1,
		ranges(text, max) {
			const found = foldedRanges(text, words, max);
			return !found.length && same !== undefined && text.trim() === same
				? [[text.indexOf(same), text.indexOf(same) + same.length]]
				: found;
		}
	};
}

const RADIX = /^([+-]?)(0[xX][\da-fA-F]+|0[oO][0-7]+|0[bB][01]+)$/;
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Reads a query that is one number as it may be written in a file (`1.50`, `1e3`, YAML's `0x1F`) as
 * the text a number of that value is searched by (`1.5`, `1000`, `31`). Undefined for any other
 * query, for one that is that text already, and for one with more digits than a double holds, which
 * is found by its digits as written.
 */
export function numberQueryText(query: string): string | undefined {
	const s = query.trim();
	const radix = RADIX.exec(s);
	let n: number;
	if (radix) n = (radix[1] === '-' ? -1 : 1) * Number(radix[2]);
	else if (DECIMAL.test(s)) n = Number(s);
	else return undefined;
	if (!Number.isFinite(n) || (!radix && losesDigits(s, n))) return undefined;
	const text = leafText(n);
	return text === s ? undefined : text;
}

const ASCII = /^[\0-\x7f]$/;

/**
 * Finds where `words` (folded) occur in `text`, in its own offsets: folding can change a text's length
 * ("ß" folds to "ss"), so each folded character remembers the character it came from. A match
 * that takes part of one ("s" of "ß") covers all of it.
 */
function foldedRanges(
	text: string,
	words: readonly string[],
	max: number
): [number, number][] {
	const from: number[] = [];
	const to: number[] = [];
	let folded = '';
	for (let i = 0; i < text.length;) {
		const c = String.fromCodePoint(text.codePointAt(i)!);
		const f = ASCII.test(c) ? c.toLowerCase() : fold(c);
		for (let k = 0; k < f.length; k++) {
			from.push(i);
			to.push(i + c.length);
		}
		folded += f;
		i += c.length;
	}
	const found: [number, number][] = [];
	for (const w of words)
		for (
			let at = folded.indexOf(w);
			at >= 0 && found.length < max * words.length;
			at = folded.indexOf(w, at + w.length)
		)
			found.push([from[at], to[at + w.length - 1]]);
	found.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	// Words can overlap ("an" and "na" in "banana"): one range for the stretch.
	const out: [number, number][] = [];
	for (const r of found) {
		const last = out.at(-1);
		if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
		else if (out.length < max) out.push([r[0], r[1]]);
		else break;
	}
	return out;
}

/** Sets how much of a long value a hit shows, and how much of it before the first match. */
const SNIPPET = 160;
const LEAD = 40;
/** Limits the matches marked in one value. */
const MAX_RANGES = 20;

/**
 * Counts the matches in `text`, from the first `found` when they are all of them; a value with more
 * than MAX_RANGES is matched through again. At least one: the value matched; one for a query of several
 * words (oneStep).
 */
const timesIn = (
	text: string,
	found: readonly unknown[],
	matcher: ValueMatcher
) =>
	matcher.oneStep
		? 1
		: Math.max(
				1,
				found.length < MAX_RANGES
					? found.length
					: matcher.ranges(text, Infinity).length
			);

/** Builds the hit for the value at `i`: its path, and its text cut down to the part around the first match. */
export function valueHit(
	list: ValueList,
	i: number,
	matcher: ValueMatcher
): ValueHit {
	const whole = list.texts[i];
	const all = matcher.ranges(whole, MAX_RANGES);
	const times = timesIn(whole, all, matcher);
	if (whole.length <= SNIPPET)
		return {
			path: list.path(i),
			text: whole,
			times,
			ranges: all,
			cutStart: false,
			cutEnd: false
		};
	let start = Math.max(0, (all[0]?.[0] ?? 0) - LEAD);
	const end = Math.min(whole.length, start + SNIPPET);
	start = Math.max(0, end - SNIPPET);
	// Never half a surrogate pair at either edge.
	if (/[\udc00-\udfff]/.test(whole[start] ?? '')) start++;
	const stop = /[\ud800-\udbff]/.test(whole[end - 1] ?? '') ? end - 1 : end;
	return {
		path: list.path(i),
		text: whole.slice(start, stop),
		times,
		ranges: all
			.filter(([a, b]) => b > start && a < stop)
			.map(([a, b]) => [Math.max(a, start) - start, Math.min(b, stop) - start]),
		cutStart: start > 0,
		cutEnd: stop < whole.length
	};
}

/**
 * Runs one search over a ValueList, a slice at a time: `step` collects what's missing as it goes and
 * scans what's collected; `take` hands over the hits found since it was last called.
 */
export class ValueScan {
	readonly hits: ValueHit[] = [];
	/** Counts every match so far, the ones past `keep` included. */
	total = 0;
	/** Counts every occurrence in every match so far: the steps a find makes, the ones past `keep` included. */
	occurrences = 0;
	readonly #list: ValueList;
	readonly #matcher: ValueMatcher;
	readonly #keep: number;
	/**
	 * Holds every match in document order, the ones past `keep` too: the value it is (a field's name:
	 * -1 less its place in the list's fields), and the occurrences in the matches before it. `hitsFrom`
	 * builds any of them again.
	 */
	readonly #matched: number[] = [];
	readonly #prior: number[] = [];
	#next = 0;
	#taken = 0;
	/** Holds matches per place in the shape, and the places changed since `takePlaces`. */
	readonly #places = new Map<number, ValuePlace>();
	readonly #changed = new Set<number>();
	#fieldsDone = false;

	constructor(list: ValueList, matcher: ValueMatcher, keep = 1000) {
		this.#list = list;
		this.#matcher = matcher;
		this.#keep = keep;
	}

	get done() {
		return this.#list.done && this.#next === this.#list.size;
	}

	/** Counts the values tested so far. */
	get scanned() {
		return this.#next;
	}

	/** Searches on until `stop()` says so (asked every 256 values) or it's through; true once through. */
	step(stop: () => boolean = () => false): boolean {
		const list = this.#list;
		const m = this.#matcher;
		for (;;) {
			const size = list.size;
			while (this.#next < size) {
				const end = Math.min(size, this.#next + 256);
				for (let i = this.#next; i < end; i++)
					if (m.test(list, i)) this.#found(i);
				this.#next = end;
				if (stop()) {
					if (this.done) this.#matchFields();
					return this.done;
				}
			}
			if (list.done) {
				this.#matchFields();
				return true;
			}
			// Collected in slices between scans, so the first hits come before the whole is read.
			// What it collects is scanned before `stop` is asked again: each slice ends with its hits.
			list.grow(stop, 16_384);
		}
	}

	/** Collects each field whose name matches, once, after the values: its count is known only once all are in. */
	#matchFields() {
		if (this.#fieldsDone) return;
		this.#fieldsDone = true;
		const m = this.#matcher;
		if (!m.keys) return;
		this.#list.fields.forEach((f, at) => {
			if (!m.name(f.name)) return;
			this.#tally(f.place, () => this.#list.pathOf(f.entry));
			this.#matched.push(-1 - at);
			this.#prior.push(this.occurrences);
			this.occurrences++;
			if (this.total++ < this.#keep) this.hits.push(this.#fieldHit(f));
		});
	}

	#fieldHit(f: ValueField): ValueHit {
		return {
			path: this.#list.pathOf(f.entry),
			key: true,
			count: f.count,
			times: 1,
			text: f.name,
			ranges: this.#matcher.ranges(f.name, MAX_RANGES),
			cutStart: false,
			cutEnd: false
		};
	}

	/** Records that the value at `i` matches: kept while there's room, and counted at its place. */
	#found(i: number) {
		const list = this.#list;
		const m = this.#matcher;
		this.#matched.push(i);
		this.#prior.push(this.occurrences);
		if (this.total++ < this.#keep) {
			const hit = valueHit(list, i, m);
			this.hits.push(hit);
			this.occurrences += hit.times;
		} else {
			const text = list.texts[i];
			this.occurrences += timesIn(text, m.ranges(text, MAX_RANGES), m);
		}
		const place = list.placeOf(i);
		if (place !== undefined) this.#tally(place, () => list.path(i));
	}

	#tally(place: number, path: () => Path) {
		const at = this.#places.get(place);
		if (at) at.count++;
		else
			this.#places.set(place, {
				place,
				path: path(),
				count: 1
			});
		this.#changed.add(place);
	}

	/** Returns the places whose count changed since the last call, with their counts so far. */
	takePlaces(): ValuePlace[] {
		const out = [...this.#changed].map((p) => ({ ...this.#places.get(p)! }));
		this.#changed.clear();
		return out;
	}

	/**
	 * Builds the hits of the matches from the `from`th on, up to `count` of them, the ones past `keep`
	 * too, with the occurrences in the matches before each.
	 */
	hitsFrom(
		from: number,
		count: number
	): { hits: ValueHit[]; before: number[] } {
		const start = Math.max(0, from);
		const end = Math.min(this.#matched.length, start + count);
		const hits: ValueHit[] = [];
		for (let k = start; k < end; k++) {
			const i = this.#matched[k];
			hits.push(
				i >= 0
					? valueHit(this.#list, i, this.#matcher)
					: this.#fieldHit(this.#list.fields[-1 - i])
			);
		}
		return { hits, before: this.#prior.slice(start, end) };
	}

	/** Returns the hits found since the last call. */
	take(): ValueHit[] {
		const out = this.hits.slice(this.#taken);
		this.#taken = this.hits.length;
		return out;
	}
}

/** Finds every value of `doc` matching `query`, at once: the first `keep` hits, how many there are, and how many times they match. */
export function searchValues(
	doc: unknown,
	query: ValueQuery,
	keep = 1000
): { hits: ValueHit[]; total: number; occurrences: number } {
	const m = valueMatcher(query);
	if (!m) return { hits: [], total: 0, occurrences: 0 };
	const scan = new ValueScan(new ValueList(doc, query.keys), m, keep);
	scan.step();
	return { hits: scan.hits, total: scan.total, occurrences: scan.occurrences };
}
