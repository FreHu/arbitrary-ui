// Searches a table, with an index built a step at a time so a million rows never hold the page. Built
// by column, as a column store keeps it: each column holds its distinct values once, and each row a
// number per column naming its value. A word is tested once per distinct value, so a city of eight
// values costs eight tests, not a million; a row then looks up its values' answers.
//
// Two passes: first each value's raw text (cheap, and what most searches match: names, ids,
// statuses), then the text it shows where that differs ("Jan 15, 2026", "€1,830.91"), which costs
// most of the work: a value is formatted once, with its column's options, the first time a row
// holds it. Text matches inside a value; an amount only whole, and a date by its words
// (HOW_KIND_MATCHES), so "4" finds a 4, not 14 or 2024. A matcher per query tests only the rows
// indexed since it last looked.
import type { FieldOptions } from './aui';
import { fold, queryWords } from './fold';
import { isPrimitive, type Row } from './shape';
import { valueText } from './table';
import { formatValue, type FormatOptions } from './values';

/** Fences each value matched only whole: a token finds it only fenced on both sides. */
const FENCE = '\u0003';
/** Marks a cell with nothing to find: empty, or true or false (an icon). */
const NONE = 0xffffffff;

type How = 'part' | 'whole' | 'words' | 'none';

/**
 * Says how a cell of each kind matches a word: inside its text (`part`), as its whole text (`whole`:
 * "4" finds 4, not 14 or 2024), by each word of it (`words`: a date's "Mar", "15", "2026"), or not
 * at all (`none`: true and false show as an icon, an image as itself). Unlisted kinds match `part`.
 */
const HOW_KIND_MATCHES: Partial<Record<string, How>> = {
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
const wholeAsWritten = (v: unknown, raw: string) =>
	typeof v === 'number'
	|| typeof v === 'bigint'
	|| (typeof v === 'string' && NUMBER_LIKE.test(raw));

/** Fences each word of a date as shown ("Mar", "15", "2026"): it matches by any of them, whole. */
const fencedWords = (text: string) =>
	FENCE
	+ text
		.split(/[\s,]+/)
		.filter(Boolean)
		.map((w) => w + FENCE)
		.join('');

/** Holds one column's distinct values, each by its number (its code), as the rows refer to them. */
interface ColumnValues {
	/** Maps a value (a primitive as itself, anything else by its raw text) to its code. */
	codes: Map<unknown, number>;
	/** Holds each value's raw text, folded. */
	raw: string[];
	/** Tells, per value, whether its raw text matches only whole. */
	rawWhole: boolean[];
	/**
	 * Holds each value's shown text, folded, where it differs from the raw ('' where it doesn't, or
	 * there's nothing to find); undefined until formatted. Whole and by-word values are fenced.
	 */
	shown: (string | undefined)[];
	/** Tells, per value, whether its shown text is fenced (whole, or by its words). */
	shownFenced: boolean[];
}

export class SearchIndex {
	readonly rows: Row[];
	readonly #columns: string[];
	readonly #o?: FormatOptions;
	readonly #options?: ReadonlyMap<string, FieldOptions | undefined>;
	/** Holds each column's distinct values. */
	readonly #values: ColumnValues[];
	/** Holds, per column, each row's value code (NONE for nothing to find), as far as `#rawDone`. */
	readonly #rowCodes: Uint32Array[];
	#rawDone = 0;
	#shownDone = 0;

	constructor(
		rows: Row[],
		columns: string[],
		o?: FormatOptions,
		/** Gives each column's options, as the table shows it with them: a renamed value is found by its name. */
		options?: ReadonlyMap<string, FieldOptions | undefined>
	) {
		this.rows = rows;
		this.#columns = columns;
		this.#o = o;
		this.#options = options;
		this.#values = columns.map(() => ({
			codes: new Map(),
			raw: [],
			rawWhole: [],
			shown: [],
			shownFenced: []
		}));
		this.#rowCodes = columns.map(() => new Uint32Array(rows.length));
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
			for (let at = 0; at < cols.length; at++) {
				const c = cols[at];
				const values = this.#values[at];
				const codes = this.#rowCodes[at];
				for (let i = this.#rawDone; i < end; i++)
					codes[i] = this.#codeOf(values, this.rows[i].cells[c]);
			}
			this.#rawDone = end;
			if (stop()) return;
		}
		while (this.#shownDone < n) {
			const end = Math.min(n, this.#shownDone + 64);
			for (let at = 0; at < cols.length; at++) {
				const values = this.#values[at];
				const codes = this.#rowCodes[at];
				for (let i = this.#shownDone; i < end; i++) {
					const code = codes[i];
					if (code === NONE || values.shown[code] !== undefined) continue;
					this.#format(at, code, this.rows[i]);
				}
			}
			this.#shownDone = end;
			if (stop()) return;
		}
	}

	/** Finds a cell value's code in its column, adding the value the first time; NONE for nothing to find. */
	#codeOf(values: ColumnValues, v: unknown): number {
		// What the cell shows as an icon has no text to find (true and false); an empty one none at all.
		if (v === null || v === undefined || typeof v === 'boolean') return NONE;
		// Keyed by the value itself where it's a primitive: a number needs no text to be looked up.
		const key = isPrimitive(v) ? v : valueText(v);
		let code = values.codes.get(key);
		if (code === undefined) {
			const raw = valueText(v);
			code = values.raw.length;
			values.codes.set(key, code);
			values.raw.push(fold(raw));
			values.rawWhole.push(wholeAsWritten(v, raw));
			values.shown.push(undefined);
			values.shownFenced.push(false);
		}
		return code;
	}

	/**
	 * Works out a value's shown text, with its column's options, from the first row that holds it.
	 * What the row adds beyond the value (a currency's symbol and decimals) is that row's: you type
	 * the number, which the raw text matches.
	 */
	#format(at: number, code: number, row: Row) {
		const values = this.#values[at];
		const c = this.#columns[at];
		const v = row.cells[c];
		if (!isPrimitive(v)) {
			values.shown[code] = '';
			return;
		}
		const shown = formatValue(c, v, row.cells, this.#o, this.#options?.get(c));
		const how = HOW_KIND_MATCHES[shown.kind] ?? 'part';
		if (how === 'none' || shown.text === valueText(v)) {
			values.shown[code] = '';
			return;
		}
		if (how === 'part') values.shown[code] = fold(shown.text);
		else {
			values.shown[code] = fold(
				how === 'whole' ? FENCE + shown.text + FENCE : fencedWords(shown.text)
			);
			values.shownFenced[code] = true;
		}
	}

	/** Tracks the rows matching `query` among those indexed so far, keeping up as more are. */
	matcher(query: string): SearchMatcher {
		return new SearchMatcher(this, queryWords(query));
	}

	/** Gives SearchMatcher what's indexed, without handing out the arrays to change. */
	view() {
		return {
			values: this.#values as readonly Readonly<ColumnValues>[],
			rowCodes: this.#rowCodes as readonly Uint32Array[],
			rawDone: this.#rawDone,
			shownDone: this.#shownDone
		} as const;
	}
}

/** Remembers, per token and column, each value's answer: 0 not tested yet, 1 no, 2 yes. */
type Answers = Uint8Array[][];

export class SearchMatcher {
	readonly #index: SearchIndex;
	readonly #tokens: string[];
	/** Holds each token fenced, as a value matched whole holds it. */
	readonly #fenced: string[];
	readonly #hit: Uint8Array;
	/** Holds each value's answer on its raw text, and on raw or shown text, per token and column. */
	#raw: Answers;
	#any: Answers;
	#rawSeen = 0;
	#shownSeen = 0;

	constructor(index: SearchIndex, tokens: string[]) {
		this.#index = index;
		this.#tokens = tokens;
		this.#fenced = tokens.map((t) => FENCE + t + FENCE);
		this.#hit = new Uint8Array(index.rows.length);
		const columns = index.view().values.length;
		const empty = () =>
			tokens.map(() =>
				Array.from({ length: columns }, () => new Uint8Array(0))
			);
		this.#raw = empty();
		this.#any = empty();
	}

	/** Tests a value's raw text for token `t`. */
	#rawHas(values: Readonly<ColumnValues>, code: number, t: number) {
		const token = this.#tokens[t];
		return values.rawWhole[code]
			? values.raw[code] === token
			: values.raw[code].includes(token);
	}

	/** Answers whether a value holds token `t`, on its raw text, or with `shown` on its shown text too. */
	#answer(
		answers: Answers,
		values: Readonly<ColumnValues>,
		col: number,
		code: number,
		t: number,
		shown: boolean
	): boolean {
		let known = answers[t][col];
		if (code >= known.length) {
			const grown = new Uint8Array(Math.max(values.raw.length, code + 1));
			grown.set(known);
			answers[t][col] = known = grown;
		}
		if (known[code]) return known[code] === 2;
		let yes = this.#rawHas(values, code, t);
		if (!yes && shown) {
			const s = values.shown[code];
			yes =
				!!s
				&& (values.shownFenced[code]
					? s.includes(this.#fenced[t])
					: s.includes(this.#tokens[t]));
		}
		known[code] = yes ? 2 : 1;
		return yes;
	}

	/** Tests whether every token is in one of row `i`'s values, raw, or shown too with `shown`. */
	#test(i: number, v: ReturnType<SearchIndex['view']>, shown: boolean) {
		const answers = shown ? this.#any : this.#raw;
		for (let t = 0; t < this.#tokens.length; t++) {
			let found = false;
			for (let col = 0; col < v.values.length && !found; col++) {
				const code = v.rowCodes[col][i];
				if (code !== NONE)
					found = this.#answer(answers, v.values[col], col, code, t, shown);
			}
			if (!found) return false;
		}
		return true;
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
		const { rawDone, shownDone } = view;
		while (this.#rawSeen < rawDone) {
			const end = Math.min(rawDone, this.#rawSeen + 4096);
			for (let i = this.#rawSeen; i < end; i++) {
				// Its values' shown text was in already: test both at once.
				const shown = i < shownDone && this.#shownSeen === i;
				this.#hit[i] = this.#test(i, view, shown) ? 1 : 0;
				if (shown) this.#shownSeen = i + 1;
			}
			this.#rawSeen = end;
			if (stop()) break;
		}
		// A value's shown text can add a match its raw text lacked; it never takes one away. Only rows
		// already tested on their raw text, so none is tested twice for the same text.
		const shownEnd = Math.min(shownDone, this.#rawSeen);
		while (this.#shownSeen < shownEnd && !stop()) {
			const end = Math.min(shownEnd, this.#shownSeen + 4096);
			for (let i = this.#shownSeen; i < end; i++)
				if (!this.#hit[i]) this.#hit[i] = this.#test(i, view, true) ? 1 : 0;
			this.#shownSeen = end;
		}
	}
}

/**
 * Matches the raw and shown text of a table's cells, ignoring case and accents; tokens are ANDed.
 * Builds the whole index at once: for a table on screen, TableSearch builds it a slice at a time.
 */
export function filterRows(
	rows: Row[],
	columns: string[],
	query: string,
	o?: FormatOptions,
	options?: ReadonlyMap<string, FieldOptions | undefined>
): Row[] {
	if (!fold(query).trim()) return rows;
	const index = searchIndex(rows, columns, o, options);
	index.step();
	return index.matcher(query).update();
}

/** Keeps one index per rows array, columns, format and options: a new query reuses it, a new layout starts over. */
const indexes = new WeakMap<
	Row[],
	{ key: string; options: unknown; index: SearchIndex }
>();

export function searchIndex(
	rows: Row[],
	columns: string[],
	o?: FormatOptions,
	options?: ReadonlyMap<string, FieldOptions | undefined>
): SearchIndex {
	const key = `${columns.join('\u0000')}|${o?.locale}|${o?.timeZone}|${o?.dates}`;
	const cached = indexes.get(rows);
	if (cached?.key === key && cached.options === options) return cached.index;
	const index = new SearchIndex(rows, columns, o, options);
	indexes.set(rows, { key, options, index });
	return index;
}
