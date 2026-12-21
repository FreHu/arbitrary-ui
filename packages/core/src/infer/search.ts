// Incremental column-store table search (tests distinct values once, raw text before formatted text).
// A nested cell is searched by the values in it, never by its JSON: each place inside a column's cells
// (`customer.name`) is a column of its own.
import { EACH, type FieldOptions, type Path } from './aui';
import { fold, queryWords } from './fold';
import { isBranch } from './find';
import { parseJsonString } from './json';
import { isPrimitive, type Row } from './shape';
import { moneyOf } from './values/money';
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

/**
 * Gives the options of a value inside a nested cell, as it shows with them once the cell is opened: its
 * column, and its path in the cell, a list's items as `EACH` (`['lines', EACH, 'sku']`). The same function
 * for the same options: another one starts the index over.
 */
export type NestedOptions = (
	column: string,
	path: Path
) => FieldOptions | undefined;

/** Holds the values at one place inside a column's nested cells (`customer.name`), however many rows have it. */
interface NestedValues extends ColumnValues {
	/** Names the field the values are under, which their format goes by; the column itself for a list's items. */
	key: string;
	options: FieldOptions | undefined;
	/** Holds each value with the object it sits in, by its code, until its shown text is worked out. */
	first: (readonly [value: unknown, parent: unknown] | undefined)[];
}

/** Describes a place inside a column's nested cells, and the places below it. */
interface NestedPlace {
	path: Path;
	key: string;
	options: FieldOptions | undefined;
	/** Marks a field an option hides: it shows nowhere, so nothing in it is found. */
	hidden: boolean;
	fields: Map<string, NestedPlace>;
	items?: NestedPlace;
	/** Holds its values' place among the index's; unset until it has one. */
	at?: number;
}

/** Holds whole numbers, one after another, in as little memory as they take. */
class Numbers {
	#held = new Uint32Array(1024);
	length = 0;
	push(n: number) {
		if (this.length === this.#held.length) {
			const grown = new Uint32Array(this.length * 2);
			grown.set(this.#held);
			this.#held = grown;
		}
		this.#held[this.length++] = n;
	}
	get(i: number) {
		return this.#held[i];
	}
}

/** Limits how deep in a cell options are looked up: a path per level would cost the square of the depth. */
const OPTIONS_DEPTH = 100;

const noValues = (): ColumnValues => ({
	codes: new Map(),
	raw: [],
	rawWhole: [],
	shown: [],
	shownFenced: []
});

export class SearchIndex {
	readonly rows: Row[];
	readonly #columns: string[];
	readonly #o?: FormatOptions;
	readonly #options?: ReadonlyMap<string, FieldOptions | undefined>;
	readonly #nestedOptions?: NestedOptions;
	/** Holds each column's distinct values, then those of each place inside nested cells, as they come up. */
	readonly #values: (ColumnValues | NestedValues)[];
	/** Holds, per column, the places inside its nested cells. */
	readonly #places: NestedPlace[];
	/**
	 * Holds the values inside every row's nested cells, row after row: each one's place in `#values` and
	 * its code there. A row's end where `#nestedEnd` says, and start where the row before ends.
	 */
	readonly #nestedAt = new Numbers();
	readonly #nestedCode = new Numbers();
	readonly #nestedEnd: Uint32Array;
	/** Holds, per column, each row's value code (NONE for nothing to find), as far as `#rawDone`. */
	readonly #rowCodes: Uint32Array[];
	#rawDone = 0;
	#shownDone = 0;

	constructor(
		rows: Row[],
		columns: string[],
		o?: FormatOptions,
		/** Gives each column's options, as the table shows it with them: a renamed value is found by its name. */
		options?: ReadonlyMap<string, FieldOptions | undefined>,
		nestedOptions?: NestedOptions
	) {
		this.rows = rows;
		this.#nestedOptions = nestedOptions;
		this.#nestedEnd = new Uint32Array(rows.length);
		this.#places = columns.map((c) => ({
			path: [],
			key: c,
			options: options?.get(c),
			hidden: false,
			fields: new Map()
		}));
		this.#columns = columns;
		this.#o = o;
		this.#options = options;
		this.#values = columns.map(noValues);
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
			// Row by row: the values inside its nested cells follow one another.
			for (let i = this.#rawDone; i < end; i++) {
				const { cells } = this.rows[i];
				for (let at = 0; at < cols.length; at++) {
					const v = cells[cols[at]];
					const branch = nestedIn(v);
					if (branch) this.#nest(this.#places[at], branch, cells);
					this.#rowCodes[at][i] = branch
						? NONE
						: this.#codeOf(this.#values[at], v);
				}
				this.#nestedEnd[i] = this.#nestedAt.length;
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
					const { cells } = this.rows[i];
					const c = cols[at];
					this.#format(values, code, c, cells[c], cells, this.#options?.get(c));
				}
			}
			const nestedEnd = this.#nestedEnd[end - 1];
			for (
				let k = this.#shownDone ? this.#nestedEnd[this.#shownDone - 1] : 0;
				k < nestedEnd;
				k++
			) {
				const values = this.#values[this.#nestedAt.get(k)] as NestedValues;
				const code = this.#nestedCode.get(k);
				const first = values.first[code];
				if (!first) continue;
				values.first[code] = undefined;
				this.#format(values, code, values.key, ...first, values.options);
			}
			this.#shownDone = end;
			if (stop()) return;
		}
	}

	/**
	 * Indexes the values inside a nested cell, each at its place in the column's cells: a name in every
	 * row's customer is one place, its distinct values held once. Walked without recursion, as data
	 * may nest deeper than the call stack.
	 */
	#nest(place: NestedPlace, cell: object, cells: unknown) {
		const todo: [NestedPlace, object][] = [[place, cell]];
		// An amount with its currency shows as one text, beside its parts.
		if (moneyOf(cell)) this.#add(place, cell, cells);
		for (let next = todo.pop(); next; next = todo.pop()) {
			const [at, branch] = next;
			const visit = (inner: NestedPlace, v: unknown) => {
				if (inner.hidden) return;
				const below = nestedIn(v);
				if (below) todo.push([inner, below]);
				if (!below || moneyOf(below)) this.#add(inner, v, branch);
			};
			if (Array.isArray(branch))
				for (const v of branch)
					visit((at.items ??= this.#place(place, at, EACH, at.key)), v);
			else
				for (const [k, v] of Object.entries(branch)) {
					let inner = at.fields.get(k);
					if (!inner) at.fields.set(k, (inner = this.#place(place, at, k, k)));
					visit(inner, v);
				}
		}
	}

	/** Makes the place `step` below `up`, in the cells of the column whose own place is `column`. */
	#place(
		column: NestedPlace,
		up: NestedPlace,
		step: Path[number],
		key: string
	): NestedPlace {
		const known = up.path.length < OPTIONS_DEPTH;
		const path = known ? [...up.path, step] : up.path;
		const options = known ? this.#nestedOptions?.(column.key, path) : undefined;
		return {
			path,
			key,
			options,
			hidden: !!options?.hidden,
			fields: new Map()
		};
	}

	/** Adds a value at a place inside a nested cell to the row being indexed. */
	#add(place: NestedPlace, v: unknown, parent: unknown) {
		if (place.at === undefined) {
			place.at = this.#values.length;
			this.#values.push({
				...noValues(),
				key: place.key,
				options: place.options,
				first: []
			});
		}
		const values = this.#values[place.at] as NestedValues;
		const known = values.raw.length;
		const code = this.#codeOf(values, v);
		if (code === NONE) return;
		if (code === known) values.first.push([v, parent]);
		this.#nestedAt.push(place.at);
		this.#nestedCode.push(code);
	}

	/** Finds a value's code among its column's or place's, adding the value the first time; NONE for nothing to find. */
	#codeOf(values: ColumnValues, v: unknown): number {
		// What the cell shows as an icon has no text to find (true and false); an empty one none at all.
		if (v === null || v === undefined || typeof v === 'boolean') return NONE;
		// Keyed by the value itself where it's a primitive: a number needs no text to be looked up.
		const key = isPrimitive(v) ? v : valueText(v);
		let code = values.codes.get(key);
		if (code === undefined) {
			// An amount object's own text is what it shows; as written, its parts are found.
			let raw = isPrimitive(v) ? valueText(v) : '';
			if (v instanceof Date) raw = v.toISOString();
			code = values.raw.length;
			values.codes.set(key, code);
			values.raw.push(fold(raw));
			values.rawWhole.push(wholeAsWritten(v, raw) || !raw);
			values.shown.push(undefined);
			values.shownFenced.push(false);
		}
		return code;
	}

	/**
	 * Works out a value's shown text, with its options, from the first object that holds it. What the
	 * object adds beyond the value (a currency's symbol and decimals) is that one's: you type the
	 * number, which the raw text matches.
	 */
	#format(
		values: ColumnValues,
		code: number,
		key: string,
		v: unknown,
		parent: unknown,
		options: FieldOptions | undefined
	) {
		const shown = formatValue(key, v, parent, this.#o, options);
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
			nestedAt: this.#nestedAt as Pick<Numbers, 'get'>,
			nestedCode: this.#nestedCode as Pick<Numbers, 'get'>,
			nestedEnd: this.#nestedEnd as Readonly<Uint32Array>,
			rawDone: this.#rawDone,
			shownDone: this.#shownDone
		} as const;
	}
}

/** Gives the object or list a cell holds, JSON in a text read as what it holds; undefined for a plain value. */
function nestedIn(v: unknown): object | undefined {
	const held = typeof v === 'string' ? parseJsonString(v) : v;
	return isBranch(held) ? held : undefined;
}

/** Remembers, per token and column (or place in nested cells), each value's answer: 0 not tested yet, 1 no, 2 yes. */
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
		this.#raw = tokens.map(() => []);
		this.#any = tokens.map(() => []);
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
		let known = (answers[t][col] ??= new Uint8Array(0));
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
		const from = i ? v.nestedEnd[i - 1] : 0;
		const to = v.nestedEnd[i];
		for (let t = 0; t < this.#tokens.length; t++) {
			let found = false;
			for (let k = from; k < to && !found; k++) {
				const at = v.nestedAt.get(k);
				found = this.#answer(
					answers,
					v.values[at],
					at,
					v.nestedCode.get(k),
					t,
					shown
				);
			}
			for (let col = 0; col < v.rowCodes.length && !found; col++) {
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
	options?: ReadonlyMap<string, FieldOptions | undefined>,
	nestedOptions?: NestedOptions
): Row[] {
	if (!fold(query).trim()) return rows;
	const index = searchIndex(rows, columns, o, options, nestedOptions);
	index.step();
	return index.matcher(query).update();
}

/** Keeps one index per rows array, columns, format and options: a new query reuses it, a new layout starts over. */
const indexes = new WeakMap<
	Row[],
	{ key: string; options: unknown; nested: unknown; index: SearchIndex }
>();

export function searchIndex(
	rows: Row[],
	columns: string[],
	o?: FormatOptions,
	options?: ReadonlyMap<string, FieldOptions | undefined>,
	nestedOptions?: NestedOptions
): SearchIndex {
	const key = `${columns.join('\u0000')}|${o?.locale}|${o?.timeZone}|${o?.dates}`;
	const cached = indexes.get(rows);
	if (
		cached?.key === key
		&& cached.options === options
		&& cached.nested === nestedOptions
	)
		return cached.index;
	const index = new SearchIndex(rows, columns, o, options, nestedOptions);
	indexes.set(rows, { key, options, nested: nestedOptions, index });
	return index;
}
