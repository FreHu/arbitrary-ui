// Searches a table, with an index built a step at a time so a million rows never hold the page: first each
// row's raw text (cheap, and what most searches match: names, ids, statuses), then the text its
// cells show where that differs ("Jan 15, 2026", "€1,830.91"), which costs nine tenths of the work.
// Text matches inside a value; an amount only whole, and a date by its words (HOW_KIND_MATCHES), so
// "4" finds a 4, not 14 or 2024. A matcher per query tests only the rows indexed since it last looked.
import { fold, queryWords } from './fold';
import { isPrimitive, type Row } from './shape';
import { valueText } from './table';
import { formatValue, type FormatOptions } from './values';

/** Separates two columns' text in a row: no search token can reach across it. */
const SEP = '\u0002';
/** Fences each value matched only whole: a token finds it only fenced on both sides. */
const FENCE = '\u0003';

/**
 * Says how a cell of each kind matches a word: inside its text (`part`), as its whole text (`whole`:
 * "4" finds 4, not 14 or 2024), by each word of it (`words`: a date's "Mar", "15", "2026"), or not
 * at all (`none`: true and false show as an icon, an image as itself). Unlisted kinds match `part`.
 */
const HOW_KIND_MATCHES: Partial<
	Record<string, 'part' | 'whole' | 'words' | 'none'>
> = {
	number: 'whole',
	money: 'whole',
	percent: 'whole',
	bytes: 'whole',
	duration: 'whole',
	date: 'words',
	boolean: 'none',
	image: 'none'
};

/** Writes a number, or text that reads as a number or a date (`4`, `"1830.91"`, `"2026-01-15T…"`), matched whole as written. */
const NUMBER_LIKE = /^[-+]?\d+(?:[.,]\d+)?$|^\d{4}-\d{2}-\d{2}/;
/** Fences each word of a date as shown ("Mar", "15", "2026"): it matches by any of them, whole. */
const fencedWords = (text: string) =>
	text
		.split(/[\s,]+/)
		.filter(Boolean)
		.map((w) => w + FENCE)
		.join('');

const wholeAsWritten = (v: unknown, raw: string) =>
	typeof v === 'number'
	|| typeof v === 'bigint'
	|| (typeof v === 'string' && NUMBER_LIKE.test(raw));

export class SearchIndex {
	readonly rows: Row[];
	readonly #columns: string[];
	readonly #o?: FormatOptions;
	/** Holds each row's raw text, folded, as far as `#rawDone`. */
	readonly #raw: string[] = [];
	/** Holds each row's shown text where it differs from the raw, folded ('' where it doesn't), as far as `#shownDone`. */
	readonly #shown: string[] = [];
	/** Holds each row's values matched only whole, as written and as shown, each fenced (FENCE); '' for none. */
	readonly #rawWhole: string[] = [];
	readonly #shownWhole: string[] = [];
	#rawDone = 0;
	#shownDone = 0;

	constructor(rows: Row[], columns: string[], o?: FormatOptions) {
		this.rows = rows;
		this.#columns = columns;
		this.#o = o;
	}

	/** Tells whether every row's raw text is in, so matches on it are complete. */
	get rawDone() {
		return this.#rawDone === this.rows.length;
	}

	get done() {
		return this.#shownDone === this.rows.length;
	}

	/** Reports 0..1, weighted as the two passes cost: the shown text is about nine times the raw. */
	get progress() {
		const n = this.rows.length;
		return n ? (this.#rawDone + 9 * this.#shownDone) / (10 * n) : 1;
	}

	/** Indexes rows until `stop()` says so (asked every few rows), or all are in. */
	step(stop: () => boolean = () => false) {
		const n = this.rows.length;
		const cols = this.#columns;
		while (this.#rawDone < n) {
			const end = Math.min(n, this.#rawDone + 256);
			for (let i = this.#rawDone; i < end; i++) {
				const cells = this.rows[i].cells;
				let text = '';
				let whole = FENCE;
				for (const c of cols) {
					const v = cells[c];
					// What the cell shows as an icon has no text to find (true and false).
					if (typeof v === 'boolean') continue;
					const raw = valueText(v);
					if (wholeAsWritten(v, raw)) whole += raw + FENCE;
					else text += raw + SEP;
				}
				this.#raw[i] = fold(text);
				this.#rawWhole[i] = whole === FENCE ? '' : fold(whole);
			}
			this.#rawDone = end;
			if (stop()) return;
		}
		while (this.#shownDone < n) {
			const end = Math.min(n, this.#shownDone + 64);
			for (let i = this.#shownDone; i < end; i++) {
				const row = this.rows[i];
				let text = '';
				let whole = FENCE;
				for (const c of cols) {
					const v = row.cells[c];
					if (!isPrimitive(v) || v === null || v === undefined) continue;
					const shown = formatValue(c, v, row.cells, this.#o);
					const how = HOW_KIND_MATCHES[shown.kind] ?? 'part';
					if (how === 'none' || shown.text === valueText(v)) continue;
					if (how === 'part') text += shown.text + SEP;
					else if (how === 'whole') whole += shown.text + FENCE;
					else whole += fencedWords(shown.text);
				}
				this.#shown[i] = text && fold(text);
				this.#shownWhole[i] = whole === FENCE ? '' : fold(whole);
			}
			this.#shownDone = end;
			if (stop()) return;
		}
	}

	/** Tracks the rows matching `query` among those indexed so far, keeping up as more are. */
	matcher(query: string): SearchMatcher {
		return new SearchMatcher(this, queryWords(query));
	}

	/** Gives SearchMatcher what's indexed, without handing out the arrays to change. */
	view() {
		return {
			raw: this.#raw,
			shown: this.#shown,
			rawWhole: this.#rawWhole,
			shownWhole: this.#shownWhole,
			rawDone: this.#rawDone,
			shownDone: this.#shownDone
		} as const;
	}
}

export class SearchMatcher {
	readonly #index: SearchIndex;
	readonly #tokens: string[];
	/** Holds each token fenced, as a value matched whole holds it. */
	readonly #fenced: string[];
	readonly #hit: Uint8Array;
	#rawSeen = 0;
	#shownSeen = 0;

	constructor(index: SearchIndex, tokens: string[]) {
		this.#index = index;
		this.#tokens = tokens;
		this.#fenced = tokens.map((t) => FENCE + t + FENCE);
		this.#hit = new Uint8Array(index.rows.length);
	}

	/**
	 * Tests whether every token is in row `i`'s text, raw or shown, or is one of its values matched
	 * whole: a token never spans two of them.
	 */
	#test(i: number, v: ReturnType<SearchIndex['view']>) {
		const { raw, shown, rawWhole, shownWhole } = v;
		const r = raw[i];
		const s = shown[i];
		const rw = rawWhole[i];
		const sw = shownWhole[i];
		return this.#tokens.every(
			(t, at) =>
				r.includes(t)
				|| (!!rw && rw.includes(this.#fenced[at]))
				|| (!!s && s.includes(t))
				|| (!!sw && sw.includes(this.#fenced[at]))
		);
	}

	/** Tells whether every row indexed so far has been tested. */
	get caughtUp() {
		const { rawDone, shownDone } = this.#index.view();
		return this.#rawSeen === rawDone && this.#shownSeen === shownDone;
	}

	/** Tells whether every row's raw text has been tested, so the raw matches are all in. */
	get rawSeen() {
		return this.#rawSeen === this.#index.rows.length;
	}

	/** Reports 0..1 of the rows tested, weighted as the index weighs its passes; never ahead of it. */
	get progress() {
		const n = this.#index.rows.length;
		return n ? (this.#rawSeen + 9 * this.#shownSeen) / (10 * n) : 1;
	}

	/** Returns the matching rows, in the table's order, among those tested so far. */
	rows(): Row[] {
		const { rows } = this.#index;
		if (!this.#tokens.length) return rows;
		const out: Row[] = [];
		for (let i = 0; i < this.#rawSeen; i++) if (this.#hit[i]) out.push(rows[i]);
		return out;
	}

	/** Runs advance, then rows. */
	update(stop: () => boolean = () => false): Row[] {
		this.advance(stop);
		return this.rows();
	}

	/**
	 * Tests the rows indexed since last time, until `stop()` says so (asked every few thousand
	 * rows) or it has caught up.
	 */
	advance(stop: () => boolean = () => false) {
		if (!this.#tokens.length) return;
		const view = this.#index.view();
		const { shown, shownWhole, rawDone, shownDone } = view;
		while (this.#rawSeen < rawDone) {
			const end = Math.min(rawDone, this.#rawSeen + 4096);
			for (let i = this.#rawSeen; i < end; i++) {
				this.#hit[i] = this.#test(i, view) ? 1 : 0;
				// Its shown text was in already, so that test covered it too.
				if (this.#shownSeen === i && i < shownDone) this.#shownSeen = i + 1;
			}
			this.#rawSeen = end;
			if (stop()) break;
		}
		// A row's shown text can add a match its raw text lacked; it never takes one away. Only rows
		// already tested on their raw text, so none is tested twice for the same text.
		const shownEnd = Math.min(shownDone, this.#rawSeen);
		while (this.#shownSeen < shownEnd && !stop()) {
			const end = Math.min(shownEnd, this.#shownSeen + 4096);
			for (let i = this.#shownSeen; i < end; i++)
				if (!this.#hit[i] && (shown[i] || shownWhole[i]))
					this.#hit[i] = this.#test(i, view) ? 1 : 0;
			this.#shownSeen = end;
		}
	}
}

/**
 * Matches substrings of raw and shown cell text, ignoring case and accents; tokens are ANDed. Builds
 * the whole index at once: for a table on screen, TableSearch builds it a slice at a time.
 */
export function filterRows(
	rows: Row[],
	columns: string[],
	query: string,
	o?: FormatOptions
): Row[] {
	if (!fold(query).trim()) return rows;
	const index = searchIndex(rows, columns, o);
	index.step();
	return index.matcher(query).update();
}

/** Keeps one index per rows array, columns and format: a new query reuses it, a new layout starts over. */
const indexes = new WeakMap<Row[], { key: string; index: SearchIndex }>();

export function searchIndex(
	rows: Row[],
	columns: string[],
	o?: FormatOptions
): SearchIndex {
	const key = `${columns.join('\u0000')}|${o?.locale}|${o?.timeZone}|${o?.dates}`;
	const cached = indexes.get(rows);
	if (cached?.key === key) return cached.index;
	const index = new SearchIndex(rows, columns, o);
	indexes.set(rows, { key, index });
	return index;
}
