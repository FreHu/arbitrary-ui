// Searches every value of a document, wherever it sits. The values are collected once into
// flat arrays (each one's text, and where it sits as its parent and key), then scanned on each
// search, with no index: on 900,000 values a scan takes 12 to 35 ms (scripts/measure-search.ts),
// and an index would do nothing for a regular expression. Collecting and scanning run a slice at
// a time, so the first hits show while the rest of a large document is still being read.
import { isBranch, leafText } from './find';
import { losesDigits, writtenIn } from './values/written-digits';
import { fold, hasEveryWord, queryWords } from './fold';
import type { Path } from './aui';

/**
 * Names the fields of each markdown block that hold what the reader sees; a text block's is `text`. An embed's
 * are there where the page shows them (markdownSearchShape): a file not read yet leaves its caption alone.
 */
const MARKDOWN_BLOCK_VALUE: Record<string, string[]> = {
	table: ['rows'],
	data: ['value'],
	embed: ['caption', 'value']
};

const MARKDOWN_FIELDS = new Set(['frontMatter', 'blocks', 'frontMatterError']);

/**
 * Tells whether a value is a markdown file (`MarkdownDoc`), or its copy in a worker, which keeps no class: by its
 * fields, so the search doesn't load the markdown parser.
 */
const isMarkdownShaped = (v: unknown): boolean =>
	isBranch(v)
	&& !Array.isArray(v)
	&& 'frontMatter' in v
	&& Object.keys(v).every((k) => MARKDOWN_FIELDS.has(k))
	&& Array.isArray((v as { blocks?: unknown }).blocks);

/** Describes what the reader looks for: every word of `text`, case and accents aside, or a regular expression. */
export interface ValueQuery {
	text: string;
	regex?: boolean;
	/** Finds rows holding each word in any of their values (ValueList.unitOf), rather than the text as typed in one value. */
	words?: boolean;
	/** Makes field names match too, not only values. */
	keys?: boolean;
}

export interface ValueHit {
	path: Path;
	/** Marks a match of the text the value shows as, where the value as written doesn't match. */
	shown?: true;
	/** Marks a match that is a field's name, the last key of `path`, its first occurrence; `count` says how many rows have it. */
	key?: true;
	count?: number;
	/** Holds the value's text as written, or as shown where only that matches; of a long one, the part around its first match. */
	text: string;
	/** Counts the matches in the whole value: the steps a find makes through it. */
	times: number;
	/** Locates the matches in `text`, as [start, end). */
	ranges: [number, number][];
	/** `text` starts after the value's start, or ends before its end. */
	cutStart: boolean;
	cutEnd: boolean;
	/**
	 * Lists, for a match of each word anywhere, the values in it holding any of the words, a step each;
	 * `path` is then the row's, or `[]` for the whole document, and `text` their texts in a line.
	 */
	parts?: Path[];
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

/**
 * Walks a document in its order, a slice at a time: every branch and value in it, each by its place
 * in the walk (`at`), its parent's, and its key there. The search's list of values and the texts they
 * show as (shown-texts.ts) both walk so, which is why the nth value of one is the nth of the other.
 */
export class DocumentWalk {
	/** Holds what's left to walk, as three stacks: one object per entry costs a third more. */
	readonly #todo: unknown[];
	readonly #todoParent: number[] = [-1];
	readonly #todoKey: (string | number)[] = [''];
	#at = 0;
	/**
	 * Marks a markdown file: the reader sees its front matter, its text blocks' text and its tables'
	 * rows, not how it keeps them (a block's kind, a table's column names, its cells again as
	 * markdown keyed by their text). Per walked entry, its depth and whether it's in the front
	 * matter, to tell the two apart; only collected for a markdown file.
	 */
	readonly markdown: boolean;
	readonly depth: number[] = [];
	readonly inFront: boolean[] = [];
	/** Holds the walked entries that are embeds: a markdown file one shows is walked as a file of its own, its depth from 0. */
	readonly #embeds = new Set<number>();

	constructor(root: unknown) {
		this.#todo = [root];
		this.markdown = isMarkdownShaped(root);
	}

	get done() {
		return !this.#todo.length;
	}

	/** Tells whether the walked entry `at` is a markdown file's own structure: no field, and no value the reader sees. */
	kept(at: number): boolean {
		if (!this.markdown) return false;
		return this.inFront[at] ? this.depth[at] === 1 : this.depth[at] <= 3;
	}

	/** Returns the text of the value walked at `at`; undefined for a branch, and for a value the reader sees nothing of. */
	textOf(at: number, value: unknown, key: string | number): string | undefined {
		// An empty front matter is no value the reader sees.
		return isBranch(value)
			|| (key === 'frontMatter' && this.kept(at) && typeof value !== 'string')
			? undefined
			: leafText(value);
	}

	/**
	 * Walks on for up to `limit` entries, or until `stop()` (asked every `mask` + 1 entries, one less
	 * than a power of two), handing each to `visit`: a value that has no text to search is passed over.
	 */
	go(
		visit: (
			at: number,
			value: unknown,
			parent: number,
			key: string | number
		) => void,
		stop: () => boolean,
		mask: number,
		limit = Infinity
	) {
		const todo = this.#todo;
		const todoParent = this.#todoParent;
		const todoKey = this.#todoKey;
		for (let n = 0; todo.length && n < limit; n++) {
			if ((n & mask) === mask && stop()) break;
			const value = todo.pop();
			const parent = todoParent.pop()!;
			const key = todoKey.pop()!;
			const at = this.#at++;
			if (this.markdown) {
				const file =
					parent === -1
					|| (this.#embeds.has(parent)
						&& key === 'value'
						&& isMarkdownShaped(value));
				this.depth[at] = file ? 0 : this.depth[parent] + 1;
				this.inFront[at] =
					!file
					&& (this.inFront[parent]
						|| (this.depth[parent] === 0 && key === 'frontMatter'));
			}
			visit(at, value, parent, key);
			if (!isBranch(value)) continue;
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
				const block =
					this.markdown && !this.inFront[at] && this.depth[at] === 2;
				const { kind } = value as { kind?: string };
				const embed = block && kind === 'embed';
				if (embed) this.#embeds.add(at);
				let keys = Object.keys(value);
				if (block) keys = MARKDOWN_BLOCK_VALUE[kind ?? ''] ?? ['text'];
				else if (this.markdown && this.depth[at] === 0)
					keys = ['frontMatter', 'blocks'];
				if (embed) keys = keys.filter((k) => k in value);
				for (let i = keys.length - 1; i >= 0; i--) {
					todo.push(
						written?.get(keys[i]) ?? (value as Record<string, unknown>)[keys[i]]
					);
					todoParent.push(at);
					todoKey.push(keys[i]);
				}
			}
		}
	}
}

/** Collects every value a document holds, as text, a slice at a time in document order. */
export class ValueList {
	readonly #walk: DocumentWalk;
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
	/** Field names are entries too, each before its value. */
	readonly keys: boolean;
	readonly #root: unknown;
	/**
	 * Holds, per walked entry, the entry of the unit it belongs to, which a search for each word anywhere
	 * matches as a whole (see unitOf).
	 */
	readonly #unit: number[] = [];
	readonly #rootIsList: boolean;

	/**
	 * Holds the text each value shows as, where that isn't as written: null for the rest. Handed over
	 * in runs, as whoever knows how values show works them out (ShownTexts).
	 */
	#shown?: (string | null)[];
	readonly #shownFolded: (string | undefined)[] = [];

	/** `awaitsShown`: the texts the values show as are to come (addShown), and a value isn't searched before its own. */
	constructor(root: unknown, keys = false, awaitsShown = false) {
		this.#walk = new DocumentWalk(root);
		this.#root = root;
		this.keys = keys;
		this.#rootIsList = Array.isArray(root);
		if (awaitsShown) this.#shown = [];
	}

	/** Takes the texts the next values show as, null for one that shows as written. */
	addShown(texts: readonly (string | null)[]) {
		const shown = (this.#shown ??= []);
		for (const text of texts) shown.push(text);
	}

	/** Forgets the texts values show as: they show another way now, whose texts are to come where `awaitsShown`. */
	resetShown(awaitsShown: boolean) {
		this.#shown = awaitsShown ? [] : undefined;
		this.#shownFolded.length = 0;
	}

	/** Counts the values that can be searched: those whose shown text is in, or all where none is to come. */
	get readable() {
		return this.#shown ? this.#shown.length : Infinity;
	}

	/** Returns the text the value at `i` shows as; undefined where it shows as written. */
	shown(i: number): string | undefined {
		return this.#shown?.[i] ?? undefined;
	}

	/** Returns the shown text as search compares it (see folded). */
	shownFolded(i: number): string | undefined {
		const text = this.shown(i);
		return text === undefined
			? undefined
			: (this.#shownFolded[i] ??= fold(text));
	}

	/**
	 * Finds the unit the walked entry `at` belongs to. In a list at the top, each item with everything
	 * it holds. In a markdown file, each item of a block's list (a table's row, a text block's
	 * paragraph or heading), else the block, and the front matter as one. Anywhere else, the whole
	 * document (entry 0).
	 */
	#unitOf(at: number, parent: number, key: string | number): number {
		if (parent === -1) return 0;
		const walk = this.#walk;
		if (!walk.markdown)
			return parent === 0 && this.#rootIsList ? at : this.#unit[parent];
		const depth = walk.depth[at];
		if (walk.inFront[at]) return depth === 1 ? at : this.#unit[parent];
		if (depth <= 2) return at;
		return depth === 4 && typeof key === 'number' ? at : this.#unit[parent];
	}

	get done() {
		return this.#walk.done;
	}

	/** Counts the values collected so far. */
	get size() {
		return this.texts.length;
	}

	/** Walks on for up to `limit` entries, or until `stop()` (asked every 1024); true once all are in. */
	grow(stop: () => boolean = () => false, limit = Infinity): boolean {
		this.#walk.go(this.#collect, stop, 1023, limit);
		return this.done;
	}

	#collect = (
		at: number,
		value: unknown,
		parent: number,
		key: string | number
	) => {
		this.#parent.push(parent);
		this.#key.push(key);
		if (this.keys) this.#place(at, parent, key, this.#walk.kept(at));
		this.#unit.push(this.#unitOf(at, parent, key));
		const text = this.#walk.textOf(at, value, key);
		if (text === undefined) return;
		this.#entry.push(at);
		this.texts.push(text);
		this.#folded.push(undefined);
	};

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

	/** Returns the walked entry of the value at `i`: its place among the branches, fields and values walked. */
	entryOf(i: number): number {
		return this.#entry[i];
	}

	/** Tells whether the value at `i` is a number as the document holds it: found from the root by its path, as only a few are asked. */
	isNumber(i: number): boolean {
		let at = this.#root;
		for (const k of this.path(i))
			at = isBranch(at)
				? (at as Record<string | number, unknown>)[k]
				: undefined;
		return typeof at === 'number' || typeof at === 'bigint';
	}

	/**
	 * Returns the walked entry of the unit the value at `i` is in: a row, a markdown block's part, or
	 * the whole document (0). A unit's values come one after another, as the list walks in document order.
	 */
	unitOf(i: number): number {
		return this.#unit[this.#entry[i]];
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
	/** Matches the value as written or as shown: one match, whichever it is. */
	test(list: ValueList, i: number): boolean;
	/** Tells whether the value matches as written, or for each word anywhere holds one of them so; else a match is of its shown text. */
	written(list: ValueList, i: number): boolean;
	/** Decides whether a field's name matches; asked only when `keys`. */
	name(text: string): boolean;
	keys: boolean;
	/** Says a value is one step however often its words occur: a query of several words, found anywhere in it. */
	oneStep: boolean;
	/** Finds the matches in `text`, the first `max` of them. */
	ranges(text: string, max: number): [number, number][];
	/**
	 * Holds the words of a search for each word anywhere, which matches a unit (a row, or the whole
	 * document: ValueList.unitOf) holding every word; undefined for a search that matches one value.
	 */
	words?: {
		count: number;
		/** Ticks in `seen` the words the value at `i` holds; true when it holds any. */
		mark(list: ValueList, i: number, seen: Uint8Array): boolean;
	};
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
			test: (list, i) =>
				re.test(list.texts[i])
				|| (list.shown(i) !== undefined && re.test(list.shown(i)!)),
			written: (list, i) => re.test(list.texts[i]),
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
	let written: ValueMatcher['written'] = (list, i) =>
		words.some((w) => list.folded(i).includes(w));
	if (same !== undefined)
		written = (list, i) =>
			list.folded(i).includes(first)
			|| (list.texts[i] === same && list.isNumber(i));
	else if (words.length === 1)
		written = (list, i) => list.folded(i).includes(first);
	const shows = (list: ValueList, i: number) => {
		const shown = list.shownFolded(i);
		return shown !== undefined && hasEveryWord(shown, words);
	};
	const test: ValueMatcher['test'] =
		words.length === 1
			? (list, i) => written(list, i) || shows(list, i)
			: (list, i) => hasEveryWord(list.folded(i), words) || shows(list, i);
	return {
		test,
		written,
		name: (text) => hasEveryWord(fold(text), words),
		keys: !!q.keys,
		oneStep: words.length > 1,
		words: q.words
			? {
					count: words.length,
					mark(list, i, seen) {
						let any = false;
						// One word: as `test` finds it, a number typed as written among them.
						if (words.length === 1) any = test(list, i);
						if (any) seen[0] = 1;
						if (words.length === 1) return any;
						const folded = list.folded(i);
						const shown = list.shownFolded(i);
						for (let k = 0; k < words.length; k++)
							if (folded.includes(words[k]) || shown?.includes(words[k])) {
								seen[k] = 1;
								any = true;
							}
						return any;
					}
				}
			: undefined,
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

/** Returns the text the value at `i` was found in: as written, or as shown where only that matches. */
const textFound = (list: ValueList, i: number, matcher: ValueMatcher) =>
	matcher.written(list, i) ? list.texts[i] : (list.shown(i) ?? list.texts[i]);

/** Builds the hit for the value at `i`: its path, and its text cut down to the part around the first match. */
export function valueHit(
	list: ValueList,
	i: number,
	matcher: ValueMatcher
): ValueHit {
	const whole = textFound(list, i, matcher);
	const all = matcher.ranges(whole, MAX_RANGES);
	const times = timesIn(whole, all, matcher);
	const as = whole === list.texts[i] ? {} : { shown: true as const };
	if (whole.length <= SNIPPET)
		return {
			path: list.path(i),
			...as,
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
		...as,
		text: whole.slice(start, stop),
		times,
		ranges: all
			.filter(([a, b]) => b > start && a < stop)
			.map(([a, b]) => [Math.max(a, start) - start, Math.min(b, stop) - start]),
		cutStart: start > 0,
		cutEnd: stop < whole.length
	};
}

/** Limits the values whose text a match of each word anywhere shows in the list of matches. */
const PART_TEXTS = 8;
const PART_GAP = ' · ';

/**
 * Builds the hit for a unit holding every word: its path, its values that hold them to step through,
 * and their texts in a line, the first PART_TEXTS of them.
 */
function unitHit(
	list: ValueList,
	unit: number,
	parts: readonly number[],
	matcher: ValueMatcher
): ValueHit {
	let text = '';
	const ranges: [number, number][] = [];
	const shown = parts
		.slice(0, PART_TEXTS)
		.map((i) => valueHit(list, i, matcher));
	shown.forEach((h, k) => {
		if (k) text += PART_GAP;
		const at = text.length + (h.cutStart ? 1 : 0);
		text += (h.cutStart ? '…' : '') + h.text + (h.cutEnd ? '…' : '');
		for (const [a, b] of h.ranges) ranges.push([at + a, at + b]);
	});
	return {
		path: list.pathOf(unit),
		text,
		times: parts.length,
		ranges,
		cutStart: false,
		cutEnd: parts.length > PART_TEXTS,
		parts: parts.map((i) => list.path(i))
	};
}

/** Holds matches listed out of all of them, in document order: some lie between that aren't listed. */
export interface ListedHits {
	hits: ValueHit[];
	/** Holds, per hit, its place among every match. */
	listed: number[];
	/** Counts, per hit, the occurrences in the matches before it. */
	before: number[];
}

/**
 * Runs one search over a ValueList, a slice at a time: `step` collects what's missing as it goes and
 * scans what's collected; `take` hands over the hits found since it was last called.
 */
export class ValueScan {
	/**
	 * Lists the first `keep` matches among the values, and as many among the field names: there are few
	 * of those, and whoever types a field's name most likely looks for it. `places` says which match each is.
	 */
	readonly hits: ValueHit[] = [];
	/** Holds, per listed hit, its place among every match, in document order. */
	readonly listed: number[] = [];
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
	/** Counts the values and the field names listed. */
	#values = 0;
	#names = 0;
	/** Holds the next field to test: each comes before the values under it, where its name first stands. */
	#nextField = 0;
	/** Holds the listed fields by their place in `hits`: how many rows have one is known once all are in. */
	readonly #fieldHits: [hit: number, field: ValueField][] = [];
	/** Holds matches per place in the shape, and the places changed since `takePlaces`. */
	readonly #places = new Map<number, ValuePlace>();
	readonly #changed = new Set<number>();
	/**
	 * Holds, for a search for each word anywhere, the units that hold every word (by `#matched`), and
	 * the unit being scanned: its entry, the words seen in it, its values holding any.
	 */
	readonly #units: { unit: number; parts: number[] }[] = [];
	#unit = -1;
	readonly #seen: Uint8Array;
	#parts: number[] = [];

	constructor(list: ValueList, matcher: ValueMatcher, keep = 1000) {
		this.#list = list;
		this.#matcher = matcher;
		this.#keep = keep;
		this.#seen = new Uint8Array(matcher.words?.count ?? 0);
	}

	get done() {
		return this.#list.done && this.#next === this.#list.size;
	}

	/** Counts the values tested so far. */
	get scanned() {
		return this.#next;
	}

	/** Tells whether the scan has come to a value whose shown text isn't in yet (ValueList.addShown). */
	get waiting() {
		return !this.done && this.#next >= this.#list.readable;
	}

	/**
	 * Searches on until `stop()` says so (asked every 256 values), it has to wait for shown texts, or it's
	 * through; true once through.
	 */
	step(stop: () => boolean = () => false): boolean {
		const list = this.#list;
		for (;;) {
			const size = Math.min(list.size, list.readable);
			while (this.#next < size) {
				const end = Math.min(size, this.#next + 256);
				this.#scan(this.#next, end);
				this.#next = end;
				if (stop()) {
					if (this.done) this.#finish();
					return this.done;
				}
			}
			if (this.done) {
				this.#finish();
				return true;
			}
			if (this.waiting) return false;
			// Collected in slices between scans, so the first hits come before the whole is read.
			// What it collects is scanned before `stop` is asked again: each slice ends with its hits.
			list.grow(stop, 16_384);
		}
	}

	/** Tests the values from `from` up to `end`: each on its own, or each word anywhere in its unit. */
	#scan(from: number, end: number) {
		const list = this.#list;
		const m = this.#matcher;
		for (let i = from; i < end; i++) {
			if (m.keys) this.#matchFields(list.entryOf(i));
			if (m.words) this.#inUnit(i);
			else if (m.test(list, i)) this.#found(i);
		}
	}

	#finish() {
		this.#closeUnit();
		if (this.#matcher.keys) this.#matchFields(Infinity);
		for (const [at, field] of this.#fieldHits) {
			if (this.hits[at].count === field.count) continue;
			this.hits[at] = { ...this.hits[at], count: field.count };
			if (at < this.#taken) this.#recounted.push([at, field.count]);
		}
	}

	/** Holds the listed fields handed over before their count was final, by their place in `hits`. */
	#recounted: [hit: number, count: number][] = [];
	/** Returns the counts of the fields already taken that changed since. */
	takeCounts(): [hit: number, count: number][] {
		const out = this.#recounted;
		this.#recounted = [];
		return out;
	}

	/** Scans the value at `i` for a search for each word anywhere: the unit before it ends where its own starts. */
	#inUnit(i: number) {
		const unit = this.#list.unitOf(i);
		if (unit !== this.#unit) {
			this.#closeUnit();
			this.#unit = unit;
		}
		if (this.#matcher.words!.mark(this.#list, i, this.#seen))
			this.#parts.push(i);
	}

	/** Records the unit scanned last when it holds every word, and starts the next afresh. */
	#closeUnit() {
		const parts = this.#parts;
		if (!parts.length) return;
		const seen = this.#seen;
		const every = seen.every(Boolean);
		seen.fill(0);
		this.#parts = [];
		if (!every) return;
		const list = this.#list;
		this.#matched.push(this.#units.length);
		this.#units.push({ unit: this.#unit, parts });
		this.#prior.push(this.occurrences);
		this.occurrences += parts.length;
		this.total++;
		if (this.#values < this.#keep)
			this.#listValue(unitHit(list, this.#unit, parts, this.#matcher));
		for (const i of parts) {
			const place = list.placeOf(i);
			if (place !== undefined) this.#tally(place, () => list.path(i));
		}
	}

	/** Lists the value's match just counted. */
	#listValue(hit: ValueHit) {
		this.#values++;
		this.hits.push(hit);
		this.listed.push(this.total - 1);
	}

	/** Records each field first met up to the walked entry `upTo` whose name matches, once, however many rows have it. */
	#matchFields(upTo: number) {
		const { fields } = this.#list;
		for (; this.#nextField < fields.length; this.#nextField++) {
			const f = fields[this.#nextField];
			if (f.entry > upTo) return;
			if (!this.#matcher.name(f.name)) continue;
			this.#tally(f.place, () => this.#list.pathOf(f.entry));
			this.#matched.push(-1 - this.#nextField);
			this.#prior.push(this.occurrences);
			this.occurrences++;
			this.total++;
			if (this.#names++ >= this.#keep) continue;
			this.#fieldHits.push([this.hits.length, f]);
			this.hits.push(this.#fieldHit(f));
			this.listed.push(this.total - 1);
		}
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
		this.total++;
		if (this.#values < this.#keep) {
			const hit = valueHit(list, i, m);
			this.#listValue(hit);
			this.occurrences += hit.times;
		} else {
			const text = textFound(list, i, m);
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
			if (i < 0) hits.push(this.#fieldHit(this.#list.fields[-1 - i]));
			else if (this.#matcher.words) {
				const { unit, parts } = this.#units[i];
				hits.push(unitHit(this.#list, unit, parts, this.#matcher));
			} else hits.push(valueHit(this.#list, i, this.#matcher));
		}
		return { hits, before: this.#prior.slice(start, end) };
	}

	/** Returns the hits listed since the last call, each with its place among every match and the occurrences before it. */
	take(): ListedHits {
		const hits = this.hits.slice(this.#taken);
		const listed = this.listed.slice(this.#taken);
		this.#taken = this.hits.length;
		return { hits, listed, before: listed.map((at) => this.#prior[at]) };
	}
}

/**
 * Finds every value and, with `keys`, every field name of `doc` matching `query`, at once: the first
 * `keep` of each in the document's order, how many there are, and how many times they match.
 */
export function searchValues(
	doc: unknown,
	query: ValueQuery,
	keep = 1000,
	/** Gives the text each value shows as, in the document's order (ShownTexts), to match those too. */
	shown?: () => readonly (string | null)[]
): { hits: ValueHit[]; total: number; occurrences: number } {
	const m = valueMatcher(query);
	if (!m) return { hits: [], total: 0, occurrences: 0 };
	const list = new ValueList(doc, query.keys, !!shown);
	if (shown) list.addShown(shown());
	const scan = new ValueScan(list, m, keep);
	scan.step();
	return { hits: scan.hits, total: scan.total, occurrences: scan.occurrences };
}
