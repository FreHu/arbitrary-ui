// Marks the words a find looks for wherever they show, as a browser's own find does: in the values it
// matched, each occurrence, and the one gone to more strongly. Through the CSS Custom Highlight API
// (`::highlight(au-find)` in hooks.css), which colors ranges of text without touching the elements,
// so the views render, select and copy as they would without it.
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import {
	valueMatcher,
	type ValueMatcher,
	type ValueQuery
} from '@arbitrary-ui/core/infer/value-search';

/** Names the highlights, as hooks.css styles them: every occurrence, and the one gone to. */
const ALL = 'au-find';
const CURRENT = 'au-find-current';
/** Limits the occurrences marked in one value: a value of thousands marks its first ones. */
const MAX_IN_VALUE = 500;

/** Finds the page's highlight `name`, made once: each view on the page adds its own ranges to it. */
function shared(name: string): Highlight | undefined {
	if (typeof CSS === 'undefined' || !('highlights' in CSS)) return undefined;
	let h = CSS.highlights.get(name);
	if (!h) {
		h = new Highlight();
		CSS.highlights.set(name, h);
	}
	return h;
}

/** Compiles a query, or returns undefined for none or a regular expression that isn't one. */
function matcherOf(query: ValueQuery | undefined): ValueMatcher | undefined {
	if (!query?.text.trim()) return undefined;
	try {
		return valueMatcher(query);
	} catch {
		return undefined;
	}
}

/**
 * Finds the occurrences in what `el` shows, as ranges of its text: its text nodes read as one text, so
 * an occurrence across inline formatting (`**Bo**ld`) is one range.
 */
function occurrencesIn(el: Element, matcher: ValueMatcher): Range[] {
	const nodes: Text[] = [];
	const starts: number[] = [];
	let text = '';
	const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	for (let n = walk.nextNode(); n; n = walk.nextNode()) {
		nodes.push(n as Text);
		starts.push(text.length);
		text += (n as Text).data;
	}
	if (!text) return [];
	/** Finds the text node and the offset in it of offset `at` in the whole; an end belongs to the node it ends. */
	const place = (at: number, end: boolean): [Text, number] => {
		let i = nodes.length - 1;
		while (i > 0 && (end ? starts[i] >= at : starts[i] > at)) i--;
		return [nodes[i], at - starts[i]];
	};
	return matcher.ranges(text, MAX_IN_VALUE).map(([a, b]) => {
		const r = document.createRange();
		r.setStart(...place(a, false));
		r.setEnd(...place(b, true));
		return r;
	});
}

/**
 * Holds one view's marks: the ranges it added to the page's highlights, taken out again before it adds
 * new ones, so two views on a page (a document and a folder) each keep their own.
 */
export class FindHighlights {
	#all: Range[] = [];
	/** Holds the ranges marked as gone to: one occurrence, or every word of the value for a query of several words. */
	#current: Range[] = [];

	/**
	 * Marks every occurrence of `query` in the elements under `root` that carry a matched path, and
	 * `current`'s occurrence among them more strongly. A query of several words steps a value at a
	 * time (oneStep), so all its words in that value are marked so. Returns the first range marked
	 * so, to scroll to; none where the value shows it only as its raw form (a date shown formatted).
	 */
	mark(
		root: ParentNode,
		query: ValueQuery | undefined,
		paths: readonly Path[],
		current?: { path: Path; occurrence: number }
	): Range | undefined {
		this.clear();
		const all = shared(ALL);
		const matcher = matcherOf(query);
		if (!all || !matcher) return undefined;
		const wanted = new Set(paths.map((p) => stringify(p)));
		const now = current && stringify(current.path);
		if (now) wanted.add(now);
		const els = [...root.querySelectorAll<HTMLElement>('[data-path]')];
		const shown = new Set(els.map((el) => el.dataset.path!));
		// A matched text shown as what it holds (JSON in a string, shown as its fields) has no element
		// of its own: its occurrences are marked in the elements of the fields below it.
		// `["a",0]` is above `["a",0,"b"]`: the text up to its `]`, then a comma.
		const unshown = [...wanted]
			.filter((p) => !shown.has(p))
			.map((p) => ({ path: p, below: `${p.slice(0, -1)},` }));
		const matchOf = (el: HTMLElement) => {
			const path = el.dataset.path!;
			if (wanted.has(path)) return path;
			return unshown.find((u) => path.startsWith(u.below))?.path;
		};
		const inCurrent: Range[] = [];
		for (const el of els) {
			const match = matchOf(el);
			if (match === undefined) continue;
			const found = occurrencesIn(el, matcher);
			for (const r of found) all.add(r);
			this.#all.push(...found);
			if (match === now) inCurrent.push(...found);
		}
		if (inCurrent.length)
			this.#current = matcher.oneStep
				? inCurrent
				: [inCurrent[Math.min(current!.occurrence, inCurrent.length - 1)]];
		const marked = shared(CURRENT);
		for (const r of this.#current) marked?.add(r);
		return this.#current[0];
	}

	/** Takes this view's marks off the page. */
	clear() {
		const all = shared(ALL);
		for (const r of this.#all) all?.delete(r);
		this.#all = [];
		const marked = shared(CURRENT);
		for (const r of this.#current) marked?.delete(r);
		this.#current = [];
	}
}
