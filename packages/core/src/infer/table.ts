import type { SettledBy } from './aui-options';
import { byUnit, unitsBeside, type UnitReader } from './values/unit-beside';
import { own, setOwn } from './record';
import {
	extent,
	internalKey,
	order,
	isEmpty,
	isNumeric,
	NUMERIC_STRING,
	type Brand,
	type Extent
} from './guards';
import { csvField } from './formats/csv-field';
import { exactAmountOf, exactTotal, sumOfDecimalTexts } from './exact-sum';
import {
	anyWritten,
	decimalPlacesIn,
	writtenAt
} from './values/written-digits';

import { isTwoPartClock, parseClock, statedTimeUnit } from './values/durations';
import { stringify } from './json';
import { oneLine, shorten } from './shorten';
import {
	collatorFor,
	compareTextKeys,
	compareDigits,
	isDigits,
	textKey,
	type TextKey
} from './text-order';
import {
	columnKey,
	isPrimitive,
	summarize,
	UNSUMMARIZED,
	type ColumnKey,
	type Row
} from './shape';
import type { FieldOptions } from './aui';
import { keyWords, namesWrittenAsIs, wordsOf, type Label } from './keys';
import {
	formatValue,
	valueName,
	type FormatOptions,
	type Sample
} from './values';
import { ownDecimals } from './values/number-format';
import {
	anyCellLooks,
	formulaAt,
	cellLook,
	lookKey,
	lookKind,
	sharedOptions,
	withLook,
	type CellLook
} from './values/cell-looks';
import {
	dateReader,
	isoMoment,
	momentWriter,
	type DateReader
} from './values/dates';
import { isDateText, msDateMoment } from './values/date-text';
import { addressKey, isAddress } from './values/ip';
import { amountIn, FROM_STRIPE, isStripeObject, moneyOf } from './values/money';
import { MISSING } from './missing-words';
import {
	mainKind,
	textAmounts,
	textsOf,
	withMoneyMarks,
	withoutIdleMultiplier,
	type ColumnTexts,
	type TextAmounts
} from './shown-amounts';
import {
	summarize as summarizeNumbers,
	valuesFor,
	type Percentile
} from './summary';

export type SortDir = 'asc' | 'desc';

/**
 * Holds a value's identity as text ("1234.5"), what filters, grouping and duplicates go by; `''` for
 * an empty cell. Not what the reader sees ("€1,234.50"), which is formatValue's text.
 */
export type ValueText = Brand<string, 'ValueText'>;

export function valueText(value: unknown): ValueText {
	if (value === undefined || value === null) return '' as ValueText;
	return (isPrimitive(value) ? String(value) : stringify(value)) as ValueText;
}

/**
 * Compares text in the data locale's order: "9" before "10", case ignored, pinyin for Chinese names. One
 * collator per locale, since building one costs more than using it for a column's sort.
 */
export function compareTextIn(
	locale: string | undefined
): (a: string, b: string) => number {
	return collatorFor(locale).compare;
}

function rank(v: unknown): number {
	if (isEmpty(v)) return 3;
	if (typeof v === 'object') return 2;
	return 0;
}

/**
 * Holds what comparing a value needs, worked out once: a sort reads each row's key once instead of
 * parsing both values again in each of its ~20M comparisons.
 */
interface SortKey extends TextKey {
	rank: number;
	value: unknown;
	/** Marks a number or bigint: compared as one, decided here rather than in each comparison. */
	numeric: boolean;
	/** Holds the text's place among the column's distinct texts (rankTexts), when a sort set it. */
	textRank?: number;
	money?: number;
	/** Holds what an IP address orders by, in a column of them (addressKey). */
	address?: string;
	/** Holds a list of objects' length: its cell reads "3 items", so it sorts by how many. */
	count?: number;
	/** Holds the text the value sorts by: as written, or for an object or a list of values the text its cell shows. */
	text: ValueText;
}

/**
 * Finds the text an object or a list sorts by: what its table cell shows, so the order matches
 * what the reader sees. A list of plain values (chips) reads as its values, in order; an object
 * as its summary (title, name, its one or two fields). Its JSON text where the summary says nothing.
 */
function shownText(value: object, title?: string, locale?: string): ValueText {
	if (Array.isArray(value)) return value.map(valueText).join(', ') as ValueText;
	const summary = summarize(value, title, locale);
	return (summary === UNSUMMARIZED ? valueText(value) : summary) as ValueText;
}

/** Works out what comparing a value needs; `title` and `locale` read an object as its cell does. */
function sortKey(value: unknown, title?: string, locale?: string): SortKey {
	const r = rank(value);
	if (r === 3)
		return {
			rank: r,
			value,
			numeric: false,
			text: '' as ValueText
		};
	const money = moneyOf(value)?.amount;
	if (r === 2 && money === undefined) {
		const items = itemCount(value);
		return {
			rank: r,
			value,
			numeric: false,
			count: items,
			text:
				items === undefined
					? shownText(value as object, title, locale)
					: ('' as ValueText)
		};
	}
	return {
		rank: r,
		value,
		numeric: isNumeric(value),
		money,
		...(typeof value === 'string' && textKey(value)),
		text: valueText(value)
	};
}

function compareKeys(a: SortKey, b: SortKey): number {
	if (a.rank !== b.rank) return a.rank - b.rank;
	if (a.rank === 3) return 0;
	if (a.address !== undefined && b.address !== undefined)
		return order(a.address, b.address);
	const x = a.value;
	const y = b.value;
	if (a.numeric && b.numeric) {
		// NaN (YAML's `.nan`) after every number: `<` and `>` call it equal to all of them.
		const nx = Number.isNaN(x);
		const ny = Number.isNaN(y);
		if (nx || ny) return Number(nx) - Number(ny);
		return order<number | bigint>(x as number | bigint, y as number | bigint);
	}
	// Money objects by amount; as text "100.00" would sort before "24.90".
	if (a.money !== undefined && b.money !== undefined) return a.money - b.money;
	const keyed = compareTextKeys(a, b);
	if (keyed !== undefined) return keyed;
	if (typeof x === 'boolean' && typeof y === 'boolean')
		return Number(x) - Number(y);
	if (a.count !== undefined && b.count !== undefined) return a.count - b.count;
	if (a.textRank !== undefined && b.textRank !== undefined)
		return a.textRank - b.textRank;
	return collatorFor(undefined).compare(a.text, b.text);
}

/**
 * Reduces the text to its shape: each ASCII digit as 0, the rest as it is. Undefined beyond ASCII, where
 * case and accents could tell two shapes apart that the collator calls the same.
 */
function shapeOf(text: string): string | undefined {
	let out = '';
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		if (c > 127) return undefined;
		out += c >= 48 && c <= 57 ? '0' : text[i];
	}
	return out;
}

/**
 * Gives each key its text's place among the distinct texts, so a sort's ~20M comparisons
 * compare numbers: the distinct texts are sorted once. By the collator, texts it calls the same
 * sharing a place; by code unit where that's the collator's order too, which is when every text
 * has one shape (fixed-format timestamps, ids): the first difference is then a digit in both,
 * in digit runs of one length, which compare as their numbers do.
 */
function rankTexts(keys: SortKey[], compare: (a: string, b: string) => number) {
	const distinct = [
		...new Set(keys.filter((k) => k.rank !== 3).map((k) => k.text))
	];
	const shape = distinct.length ? shapeOf(distinct[0]) : undefined;
	const oneShape =
		shape !== undefined && distinct.every((t) => shapeOf(t) === shape);
	distinct.sort(oneShape ? order : compare);
	const ranks = new Map<string, number>();
	let r = 0;
	distinct.forEach((t, i) => {
		if (i > 0 && (oneShape || compare(distinct[i - 1], t) !== 0)) r++;
		ranks.set(t, r);
	});
	for (const k of keys) if (k.rank !== 3) k.textRank = ranks.get(k.text);
}

export const compareValues = (a: unknown, b: unknown): number =>
	compareKeys(sortKey(a), sortKey(b));

/**
 * Reads each value's moment, when every filled one is an ISO date or date-time (isoMoment): such a
 * column sorts by time, so `+01:00` and `Z` fall where they happen. Decided for the whole column,
 * as by time for some pairs and by text for others would contradict itself.
 */
function moments(
	values: unknown[],
	filled: number[],
	/** Reads a column of dates, whose numbers are dates too. */
	dates: DateReader | undefined
): Float64Array | undefined {
	if (!filled.length) return undefined;
	const out = new Float64Array(values.length);
	for (const i of filled) {
		const v = values[i];
		const t =
			(typeof v === 'string' ? (isoMoment(v) ?? msDateMoment(v)) : undefined)
			?? dates?.(v)?.ms;
		if (t === undefined) return undefined;
		out[i] = t;
	}
	return out;
}

/**
 * Orders the places of a column's values by their number, when every filled one is a text of digits: `"0.5"`
 * after `"0.25"`, as amounts sort. Decided for the whole column, as moments are.
 */
function byDigits(
	values: unknown[],
	filled: number[]
): ((i: number, j: number) => number) | undefined {
	if (!filled.length) return undefined;
	const n = new Float64Array(values.length);
	for (const i of filled) {
		const v = values[i];
		if (typeof v !== 'string' || !isDigits(v)) return undefined;
		n[i] = Number(v);
	}
	// Two texts a double can't tell apart compare digit by digit.
	return (i, j) =>
		n[i] - n[j] || compareDigits(values[i] as string, values[j] as string);
}

/**
 * Orders the places of a column's values by the amounts its cells show (`9.5%` after `9.25%`), those that show
 * none after the rest, as `others` orders them.
 */
function byAmounts(
	values: unknown[],
	filled: number[],
	{ read }: TextAmounts,
	others: (i: number, j: number) => number
): (i: number, j: number) => number {
	const n = new Float64Array(values.length).fill(NaN);
	for (const i of filled) n[i] = read(values[i]) ?? NaN;
	const none = (i: number) => Number(Number.isNaN(n[i]));
	return (i, j) => none(i) - none(j) || (none(i) ? others(i, j) : n[i] - n[j]);
}

/** Orders the places of a column's values by the IP addresses they are, any other value after them as it sorts elsewhere. */
function byAddresses(
	values: unknown[],
	filled: number[],
	locale: string | undefined,
	title: string | undefined
): (i: number, j: number) => number {
	const keys = values.map((v) =>
		typeof v === 'string' ? addressKey(v) : undefined
	);
	const rest = filled.filter((i) => keys[i] === undefined);
	const others = new Map(
		rest.map((i) => [i, sortKey(values[i], title, locale)])
	);
	rankTexts([...others.values()], compareTextIn(locale));
	return (i, j) => {
		const x = keys[i];
		const y = keys[j];
		if (x !== undefined && y !== undefined) return order(x, y);
		if (x === undefined && y === undefined)
			return compareKeys(others.get(i)!, others.get(j)!);
		return x === undefined ? 1 : -1;
	};
}

/**
 * Sorts stably; empty values stay last in both directions. Each row's value is read once and
 * the row numbers sorted: a million rows make ~20M comparisons, and looking the cells up in
 * each one cost more than comparing them. A column of plain numbers compares from a typed
 * array, with no type checks per comparison.
 *
 * Amounts in different currencies don't compare: money objects, and a column whose currency
 * `currencyOf` reads from each row, sort by currency code (in both directions), then by amount
 * within it. Rows of no currency come after the rest. `locale` orders text (the data locale);
 * objects sort by the text their cells show, read with the column's `title` option. `reads` reads the
 * column: one whose texts are amounts sorts by them, one shown as written by its text, `1.9` before `1.10`, one
 * whose values have names by those.
 */
export function sortRows(
	rows: Row[],
	column: string,
	dir: SortDir,
	reads: ColumnReads,
	currencyOf?: (row: Row) => string | undefined,
	locale?: string,
	title?: string
): Row[] {
	if (reads.units) {
		const { units, ...plain } = reads;
		// 4 ms before 2 s: by the numbers in one unit, those that don't convert a block for each.
		const own = new Map(
			inOneUnit(rows, column, reads).map((r, i) => [r, rows[i]])
		);
		const unitOf = units.all ? undefined : (r: Row) => units(r.cells)?.unit;
		return sortRows(
			[...own.keys()],
			column,
			dir,
			plain,
			unitOf,
			locale,
			title
		).map((r) => own.get(r)!);
	}
	const sign = dir === 'asc' ? 1 : -1;
	const values = rows.map((r) => r.cells[column]);
	const filled: number[] = [];
	const empty: number[] = [];
	values.forEach((v, i) => (isEmpty(v) ? empty : filled).push(i));
	const { asWritten, names } = reads;
	const times = names ? undefined : moments(values, filled, reads.dates);
	// A few amounts among texts don't make a column of amounts.
	const amounts =
		!names && !asWritten && !reads.addresses && reads.amounts?.most
			? reads.amounts
			: undefined;
	const numbers =
		names || times || asWritten ? undefined : byDigits(values, filled);
	let keys: SortKey[] | undefined;
	let several = !!currencyOf;
	let by: (i: number, j: number) => number;
	if (names) {
		const shown = values.map((v) =>
			sortKey(names.of(v) ?? (isPrimitive(v) ? valueText(v) : v), title, locale)
		);
		rankTexts(shown, compareTextIn(locale));
		const n = names.numberIn && values.map(names.numberIn);
		by = (i, j) =>
			(n ? numbersFirst(n[i], n[j]) : 0) || compareKeys(shown[i], shown[j]);
	} else if (!times && filled.every((i) => typeof values[i] === 'number')) {
		const n = Float64Array.from(values, (v) => (v as number) ?? 0);
		// A difference that is NaN has a NaN in it (or two infinities): NaN goes after every number.
		by = (i, j) => {
			const d = n[i] - n[j];
			return d === d ? d : Number(n[i] !== n[i]) - Number(n[j] !== n[j]);
		};
	} else if (times) {
		by = (i, j) => times[i] - times[j];
	} else if (numbers) {
		by = numbers;
	} else if (reads.addresses) {
		by = byAddresses(values, filled, locale, title);
	} else {
		several = true;
		// Ranked only once two cells are no amounts: a column of them needs no order of its texts.
		const others = (i: number, j: number) => {
			if (!keys) {
				keys = values.map((v) => sortKey(v, title, locale));
				rankTexts(keys, compareTextIn(locale));
			}
			return compareKeys(keys[i], keys[j]);
		};
		by = amounts ? byAmounts(values, filled, amounts, others) : others;
	}
	const blocks = several
		? currencyBlocks(
				rows.length,
				filled,
				(i) => currencyOf?.(rows[i]) ?? ownCurrency(rows[i], column, reads)
			)
		: undefined;
	filled.sort(
		blocks
			? (i, j) => blocks[i] - blocks[j] || by(i, j) * sign || i - j
			: (i, j) => by(i, j) * sign || i - j
	);
	return [...filled, ...empty].map((i) => rows[i]);
}

/**
 * Gives each row's place by its currency code, rows without one last; undefined when the rows
 * share one currency (or none), so a plain column pays nothing.
 */
function currencyBlocks(
	length: number,
	filled: number[],
	currencyOf: (i: number) => string | undefined
): Int32Array | undefined {
	const codes = new Map<number, string>();
	const distinct = new Set<string>();
	for (const i of filled) {
		const c = currencyOf(i);
		if (c === undefined) continue;
		codes.set(i, c);
		distinct.add(c);
	}
	if (distinct.size === 0) return undefined;
	if (distinct.size === 1 && codes.size === filled.length) return undefined;
	const place = new Map([...distinct].sort().map((c, n) => [c, n]));
	const out = new Int32Array(length).fill(distinct.size);
	for (const [i, c] of codes) out[i] = place.get(c)!;
	return out;
}

/** Counts a list of objects' items: its cell reads "3 items", so it sorts and shades by how many. */
export function itemCount(v: unknown): number | undefined {
	return Array.isArray(v) && !v.every(isPrimitive) ? v.length : undefined;
}

/** Reads the number a cell's color scale goes by: its amount, or how many objects its list holds. */
export const scaledAmount = (v: unknown) => amountIn(v) ?? itemCount(v);

type ReadNumber = (v: unknown) => number | undefined;

/** Holds each column's range per rows and way of reading, so a table that adds or hides a column reads only that one. */
const ranges = new WeakMap<
	// eslint-disable-next-line no-restricted-syntax -- goes by a function, which perColumn's key can't hold
	readonly Row[],
	Map<ReadNumber, Map<string, Extent | undefined>>
>();

/**
 * Finds the min and max of a column's numbers across all rows, or undefined when it has none.
 * `read` takes the number from a cell: the column's reader (amountReader), or itemCount for lists. Rows are
 * never changed in place, so a range is read once per rows, column and `read`.
 */
export function numericRange(
	rows: readonly Row[],
	column: string,
	read: ReadNumber
): Extent | undefined {
	let byRead = ranges.get(rows);
	if (!byRead) ranges.set(rows, (byRead = new Map()));
	let byColumn = byRead.get(read);
	if (!byColumn) byRead.set(read, (byColumn = new Map()));
	if (byColumn.has(column)) return byColumn.get(column);
	let min = Infinity;
	let max = -Infinity;
	for (const r of rows) {
		const n = read(r.cells[column]);
		if (n === undefined) continue;
		if (n < min) min = n;
		if (n > max) max = n;
	}
	const range = min <= max ? { min, max } : undefined;
	byColumn.set(column, range);
	return range;
}

/** Finds where `v` sits between the column's min (0) and max (1); 0.5 when every value is equal. */
export function rangePosition(
	v: unknown,
	range: Extent | undefined,
	read: ReadNumber
): number | undefined {
	const n = read(v);
	if (!range || n === undefined) return undefined;
	if (range.max === range.min) return 0.5;
	return (n - range.min) / (range.max - range.min);
}

export const AGGREGATES = [
	'count',
	'distinct',
	'sum',
	'avg',
	'min',
	'max',
	'median',
	'stdev',
	'range',
	'p90',
	'p95',
	'p99'
] as const;
export type Aggregate = (typeof AGGREGATES)[number];

/** Lists the totals that describe how a column's values spread, beside the plain totals: a menu's second row. */
export const STATISTICS: readonly Aggregate[] = [
	'median',
	'stdev',
	'range',
	'p90',
	'p95',
	'p99'
];

/** Gives the percentile a total names, for `p90` 90. */
const PERCENTILE_OF: Partial<Record<Aggregate, Percentile>> = {
	p90: 90,
	p95: 95,
	p99: 99
};

/**
 * Says how many values a percentile total needs to mean more than the extreme value (valuesFor), and
 * undefined for any other total.
 */
export function valuesNeeded(fn: Aggregate): number | undefined {
	const p = PERCENTILE_OF[fn];
	return p === undefined ? undefined : valuesFor(p);
}

/** Tells what a column holds, as far as totals go. */
export type ColumnKind = 'measure' | 'date' | 'other';

/**
 * Lists the totals that mean something for a column with cells of `kinds`: sums, averages and how they spread for measures;
 * earliest, median and latest for dates; for IDs, text and flags only counting. Min of a status is
 * just alphabetical order.
 */
export function aggregatesFor(...kinds: ColumnKind[]): Aggregate[] {
	if (kinds.includes('measure')) return [...AGGREGATES];
	if (kinds.includes('date'))
		return ['count', 'distinct', 'min', 'median', 'max'];
	return ['count', 'distinct'];
}

/**
 * Computes a total that describes how a column's values spread, from summarize: the median, the sample
 * standard deviation, the range, a percentile. Dates give the median moment, written as the column
 * writes its dates (momentWriter). Undefined with too few values (one for a
 * standard deviation, valuesFor for a percentile) or none.
 */
function statistic(
	values: unknown[],
	fn: Aggregate,
	{ dates, amounts: texts }: ColumnReads
): unknown {
	const amounts = dates
		? undefined
		: summarizeNumbers(values, texts?.read ?? amountIn);
	if (amounts) {
		// A computed figure keeps one decimal more than the values have (summarize), not every digit
		// a division leaves; the range is exact, as its ends are.
		const rounded = (v: number | undefined) =>
			v === undefined ? v : Number(v.toFixed(amounts.decimals));
		if (fn === 'median') return rounded(amounts.median);
		if (fn === 'stdev') return rounded(amounts.stdev);
		if (fn === 'range') return amounts.max - amounts.min;
		const p = PERCENTILE_OF[fn];
		return p === undefined ? undefined : rounded(amounts.percentiles[p]);
	}
	if (fn !== 'median') return undefined;
	const read = dates ?? readDateAlone;
	const moments = summarizeNumbers(values, (v) => read(v)?.ms);
	return moments && momentWriter(values, read)(moments.median);
}

/** Reads a date by itself, with no key nor options to say more of it. */
const readDateAlone = dateReader([], undefined);

/** Decides a column's kind from how its values format: `number`, `money` → measure; `plain` IDs aren't. */
export function columnKind(formattedKind: string | undefined): ColumnKind {
	if (formattedKind === 'date') return 'date';
	return formattedKind && MEASURE_KINDS.has(formattedKind)
		? 'measure'
		: 'other';
}
/** Lists the formatted kinds that are amounts: they sum, average and chart. */
export const MEASURE_KINDS = new Set([
	'number',
	'money',
	'percent',
	'bytes',
	'duration'
]);

/** Gives the currency a row's cell states itself, in a money object or a text: its column reads it. */
const ownCurrency = (
	{ cells }: Row,
	column: string,
	{ amounts }: ColumnReads
): string | undefined =>
	amounts ? amounts.currency(cells) : moneyOf(cells[column])?.currency;

/**
 * Keeps a figure over money objects in their currency, as a money object, where every member's is
 * the same one: a group's sum of €-amounts is €. Else the figure as it is, null for none.
 */
function inCurrencyOf(
	members: Row[],
	c: string,
	v: unknown,
	reads: ColumnReads
): unknown {
	if (typeof v !== 'number') return v ?? null;
	let currency: string | undefined;
	for (const m of members) {
		if (isEmpty(m.cells[c])) continue;
		const own = ownCurrency(m, c, reads);
		if (!own || (currency && own !== currency)) return v;
		currency = own;
	}
	return currency ? { amount: v, currency } : v;
}

/** Writes a figure as the column's cells are, for a cell of its own: a sum of `PT45M` and `PT2H` as `PT9900S`. */
const asCell = (v: unknown, { amounts }: ColumnReads): unknown =>
	amounts && typeof v === 'number' ? amounts.write(v) : v;

/** Gives a money object's amount as written (`"24.90"` stays text, for an exact sum); else the value itself. */
function amountBeside(v: unknown): unknown {
	if (moneyOf(v) === undefined) return v;
	const o = v as Record<string, unknown>;
	return o.amount ?? o.value;
}

/**
 * Gives what min and max rank a cell by, as the column sorts; undefined for one they leave out. They rank amounts,
 * lengths, dates, versions and IP addresses only, as the alphabetically first text answers nothing anyone asks.
 */
function rankKey(
	v: unknown,
	{ dates, amounts, asWritten, addresses }: ColumnReads,
	ranksVersions: () => boolean
): SortKey | undefined {
	// In a column of dates another number is none of them, and no lowest or highest.
	if (dates) {
		const date = dates(v);
		return date && sortKey(date.ms);
	}
	if (addresses) {
		const address = typeof v === 'string' ? addressKey(v) : undefined;
		return address === undefined ? undefined : { ...sortKey(v), address };
	}
	const n = amounts?.read(v);
	if (amounts && !asWritten) return n === undefined ? undefined : sortKey(n);
	if (typeof v === 'object' && moneyOf(v) === undefined) return undefined;
	const text = typeof v === 'string';
	const key = sortKey(text && !asWritten ? (amountIn(v) ?? v) : v);
	const ranked =
		key.numeric
		|| key.money !== undefined
		|| key.ms !== undefined
		|| (key.version !== undefined && ranksVersions())
		|| n !== undefined
		|| (text && (isDateText(v) || isDigits(v)));
	return ranked ? key : undefined;
}

/** Tells, once asked, whether min and max rank versions over `rows`: beside dates, a version comes neither before nor after. */
function versionsRank(rows: readonly Row[], column: string): () => boolean {
	let ranks: boolean | undefined;
	return () =>
		(ranks ??= !rows.some((r) => {
			const v = r.cells[column];
			return typeof v === 'string' && isDateText(v);
		}));
}

/** Holds what reads a column's cells as they show, for the figures over it, where a plain look at the value isn't enough. */
export interface ColumnReads {
	/** Reads a column of dates: digits there are days or moments, never amounts. */
	dates?: DateReader;
	/** Reads a column whose cells state their amounts as text (textAmounts). */
	amounts?: TextAmounts;
	/** Reads the amounts beside the dates, for a figure over rows that hold more of them. */
	beside?: TextAmounts;
	/** Names the column these were converted from: a cell empty beside an amount there was left out. */
	source?: string;
	/** Says the column orders as its text is written: versions, and text an option forces. */
	asWritten?: true;
	/**
	 * Holds the column's options where its cells may each show their own way (countedKind), and for a chart, whose
	 * groups share one scale, which rows it counts of all (readsForChart).
	 */
	looks?: {
		fieldOptions: FieldOptions | undefined;
		counts?: (r: Pick<Row, 'cells'>) => boolean;
	};
	/** Says the column holds IP addresses: they order by their value, before any other text. */
	addresses?: true;
	/** Reads what a column whose values have names sorts by (namesShown). */
	names?: NamesRead;
	/** Reads the unit a field beside each number states for it, where one does: a figure adds up only alike ones. */
	units?: UnitReader;
}

/** Says what a column whose values have names sorts by. */
export interface NamesRead {
	/** Gives the name a value shows, or a list its values' names; undefined for one without any. */
	of: (value: unknown) => string | undefined;
	/** Gives the number in a code, where the column's codes count: those come first, in its order (numbersFirst). */
	numberIn?: (value: unknown) => number | undefined;
}

/** Orders two codes by the numbers in them, one without any after the rest; 0 where that tells nothing. */
export const numbersFirst = (a: number | undefined, b: number | undefined) =>
	a === undefined || b === undefined
		? Number(a === undefined) - Number(b === undefined)
		: a - b;

/** Splits a code into its number and what is around it, `P#` for `P10`; undefined for one with no number or several. */
function countedCode(code: string): { n: number; around: string } | undefined {
	if (isDigits(code)) return { n: Number(code), around: '#' };
	const [, before, digits, after] = /^(\D*)(\d+)(\D*)$/.exec(code) ?? [];
	return digits === undefined
		? undefined
		: { n: Number(digits), around: `${before}#${after}` };
}

/**
 * Reads what a column sorts by where the `values` option names its values: the names, which the reader sees. Where
 * most of the different values it holds are alike but for a number (`1` Low, `2` Medium; `P1`, `P2`), that number's
 * order says something and comes first. Undefined where no value held has a name, and where the column sorts right by
 * itself: numbers alone, or mostly dates.
 */
function namesShown(
	rows: readonly Row[],
	column: string,
	fieldOptions: FieldOptions | undefined
): NamesRead | undefined {
	if (!Object.keys(fieldOptions?.values ?? {}).length) return undefined;
	const nameOf = (v: unknown) => valueName(v, fieldOptions);
	const names: NamesRead['of'] = (v) => {
		if (!Array.isArray(v) || !v.every(isPrimitive)) return nameOf(v);
		const all = v.map(nameOf);
		return all.some((name) => name !== undefined)
			? all.map((name, i) => name ?? valueText(v[i])).join(', ')
			: undefined;
	};
	let named = false;
	const held = new Set<string>();
	/** Counts the different values alike but for their number, by what is around it. */
	const alike = new Map<string, number>();
	const DATE = 'date';
	for (const { cells } of rows) {
		const v = cells[column];
		if (isEmpty(v)) continue;
		const text = valueText(v);
		if (held.has(text)) continue;
		held.add(text);
		named ||= names(v) !== undefined;
		if (!isPrimitive(v)) continue;
		const around = isDateText(text) ? DATE : countedCode(text)?.around;
		if (around !== undefined) alike.set(around, (alike.get(around) ?? 0) + 1);
	}
	if (!named) return undefined;
	const most = [...alike].find(([, n]) => n > held.size / 2);
	if (!most) return { of: names };
	const [around, n] = most;
	if (around === DATE || (around === '#' && n === held.size)) return undefined;
	return {
		of: names,
		numberIn: (v) => {
			const code =
				isPrimitive(v) && !isEmpty(v) ? countedCode(valueText(v)) : undefined;
			return code?.around === around ? code.n : undefined;
		}
	};
}

/**
 * Tells whether a column orders as its text is written, `1.9` before `1.10`: versions, and text an option forces.
 * `texts` says what its cells are: `rev` over amounts of money is revenue, and orders by them.
 */
export const ordersAsWritten = (
	column: string,
	fieldOptions: FieldOptions | undefined,
	texts: () => ColumnTexts
): boolean =>
	fieldOptions?.format === 'version'
	|| fieldOptions?.format === 'text'
	|| (fieldOptions?.format !== 'ip'
		&& ((namesWrittenAsIs(fieldOptions?.as ?? column)
			&& !(wordsOf(column, fieldOptions).at(-1) === 'rev' && texts().money))
			|| texts().versions));

/**
 * Gives what reads a column's cells as they show, from all the table's `rows`. `dates` says a figure counts its dates:
 * `most` where most cells are dates, `some` where versions or addresses among them would be counted first.
 */
export function columnReads(
	rows: readonly Row[],
	column: string,
	fieldOptions: FieldOptions | undefined,
	dates?: 'most' | 'some'
): ColumnReads {
	const amounts = textAmounts(rows, column, fieldOptions);
	const texts = () => textsOf(rows, column, fieldOptions);
	const asWritten = ordersAsWritten(column, fieldOptions, texts);
	const names =
		dates === 'most' || amounts?.most
			? undefined
			: namesShown(rows, column, fieldOptions);
	if (dates === 'most' || (dates && !asWritten && !texts().addresses))
		return {
			dates: dateReader(wordsOf(column, fieldOptions), fieldOptions),
			...(names && { names }),
			// Stated to be dates, its other cells decide no figure.
			...(amounts && fieldOptions?.format !== 'date' && { beside: amounts })
		};
	// Cells that write their unit themselves (`4%`) need none from beside them.
	const units =
		amounts && (amounts.mixed || amounts.kind !== 'number')
			? undefined
			: unitsBeside(rows, column, fieldOptions);
	return {
		...(units && { units }),
		...(anyCellLooks() && { looks: { fieldOptions } }),
		...(amounts && { amounts }),
		...(asWritten && { asWritten: true }),
		...(names && { names }),
		...(texts().addresses && { addresses: true })
	};
}

/** Gives what reads a column's cells for a figure over `rows`, some of the table's: it counts the kind most of them have. */
export const readsOver = (
	reads: ColumnReads,
	rows: readonly Row[]
): ColumnReads => {
	const { dates, beside, amounts } = reads;
	if (dates && beside)
		return beside.outnumber(rows, dates)
			? { amounts: beside.over(rows) }
			: reads;
	return amounts ? { ...reads, amounts: amounts.over(rows) } : reads;
};

/** Gives what reads a column's cells for a chart over `rows`: each of its groups counts the kind most of all of them have. */
export function readsForChart(
	reads: ColumnReads,
	rows: readonly Row[],
	column: string
): ColumnReads {
	const over = readsOver(reads, rows);
	const counts = over.looks && countedKind(rows, column, over.looks);
	return {
		...over,
		...(over.amounts && { amounts: over.amounts.held() }),
		...(counts && { looks: { ...over.looks!, counts } })
	};
}

/**
 * Tells which rows a figure over `rows` counts where their cells each show their own way: those of the kind
 * most of its numbers have, since 6.7% and 79,195 don't add up. Undefined where every one is alike.
 */
function countedKind(
	rows: readonly Row[],
	column: string,
	{ fieldOptions, counts: held }: NonNullable<ColumnReads['looks']>
): ((r: Pick<Row, 'cells'>) => boolean) | undefined {
	if (held) return held;
	if (!anyCellLooks()) return undefined;
	const kinds = new Map<CellLook | undefined, string>();
	const kindOf = (r: Pick<Row, 'cells'>) => {
		const own = cellLook(r.cells, column, fieldOptions);
		let kind = kinds.get(own);
		if (kind === undefined)
			kinds.set(
				own,
				(kind = lookKind(own ? withLook(fieldOptions, own) : fieldOptions))
			);
		return kind;
	};
	const counts = new Map<string, number>();
	for (const r of rows)
		if (typeof r.cells[column] === 'number') {
			const kind = kindOf(r);
			counts.set(kind, (counts.get(kind) ?? 0) + 1);
		}
	if (counts.size < 2) return undefined;
	const currencies = [...counts.keys()].filter((k) => /^[A-Z]{3}$/.test(k));
	// Statements name the currency in the first row only: a plain number beside one currency is of it.
	const same =
		currencies.length === 1
			? (kind: string) => (kind === currencies[0] ? '' : kind)
			: (kind: string) => kind;
	const by = new Map<string, number>();
	for (const [kind, n] of counts)
		by.set(same(kind), (by.get(same(kind)) ?? 0) + n);
	if (by.size < 2) return undefined;
	const most = mainKind([...by]);
	return (r) => typeof r.cells[column] !== 'number' || same(kindOf(r)) === most;
}

/**
 * Gives the options a figure over `rows` shows by where cells have looks of their own: the cells' where all share
 * one, so `(10)` and `(20)` add up to `(30)`, else what they agree on. Undefined where none has one.
 */
function figureOptions(
	rows: readonly Row[],
	column: string,
	fieldOptions: FieldOptions | undefined
): FieldOptions | undefined {
	if (!anyCellLooks()) return undefined;
	const looks = new Set<CellLook | undefined>();
	for (const r of rows)
		if (typeof r.cells[column] === 'number')
			looks.add(cellLook(r.cells, column, fieldOptions));
	if (![...looks].some(Boolean)) return undefined;
	const distinct = new Map<string, FieldOptions>();
	for (const own of looks) {
		const { look, ...rest } =
			(own ? withLook(fieldOptions, own) : fieldOptions) ?? {};
		// A cell its sender hid counts as the others do, and shows as they do.
		const options = { ...rest, look: look && { ...look, hidden: undefined } };
		distinct.set(lookKey(options), options);
	}
	return sharedOptions([...distinct.values()]);
}

/** Gives what reads a cell's amount, of a column read by `reads`. */
export const amountReader = ({ amounts }: ColumnReads): ReadNumber =>
	amounts?.read ?? amountIn;

/** Gives what reads the number a range filter goes by, of a column read by `reads`. */
export const rangeReader = ({ amounts }: ColumnReads): ReadNumber =>
	amounts?.within ?? amountIn;

/** Gives what reads the number a range filter goes by from a row, in the unit its column's figures count in. */
export const rowNumber = (column: string, reads: ColumnReads) => {
	const read = rangeReader(reads);
	return ({ cells }: Pick<Row, 'cells'>): number | undefined => {
		const n = read(cells[column]);
		return n === undefined ? n : (reads.units?.(cells)?.convert(n) ?? n);
	};
};

/** Gives rows with column `column`'s numbers in the unit its figures count in: 2,000 for the 2 of a row in seconds. */
export function inOneUnit(
	rows: Row[],
	column: string,
	{ units, amounts }: ColumnReads
): Row[] {
	return rows.map((r) => {
		const v = r.cells[column];
		const n = amounts?.read(v) ?? amountIn(v);
		const unit = units?.(r.cells);
		return n === undefined || !unit
			? r
			: { ...r, cells: { ...r.cells, [column]: unit.convert(n) } };
	});
}

/**
 * Aggregates one column. Sum/avg use amounts only (numbers, and digits in a string), added as the
 * decimals they're written as (exactTotal): a sum past 2^53 is a bigint, or its text where it has
 * more digits than a double holds. Min/max use the table's sort order, so dates and text work too. Returns undefined when there is nothing to aggregate.
 * `reads` reads a column of dates, or of amounts stated as text, which add up in milliseconds or percent.
 */
export function aggregate(
	all: Row[],
	column: string,
	fn: Aggregate,
	ofColumn: ColumnReads
): unknown {
	if (ofColumn.units && fn !== 'count' && fn !== 'distinct') {
		const { units, ...reads } = ofColumn;
		const parts = byUnit(all, column, units);
		return aggregate(
			parts.length === 1 ? inOneUnit(all, column, ofColumn) : all,
			column,
			fn,
			reads
		);
	}
	const counted =
		ofColumn.looks
		&& fn !== 'count'
		&& fn !== 'distinct'
		&& countedKind(all, column, ofColumn.looks);
	const rows = counted ? all.filter(counted) : all;
	const reads = readsOver(ofColumn, rows);
	const texts = reads.amounts;
	if (fn !== 'count' && fn !== 'distinct' && texts?.undecided(rows))
		return undefined;
	const values = rows.map((r) => r.cells[column]).filter((v) => !isEmpty(v));
	switch (fn) {
		case 'count':
			return values.length;
		case 'distinct':
			return new Set(values.map(valueText)).size;
		case 'sum':
		case 'avg': {
			// What isn't read stays out of the sum, digits or not.
			const strict = texts?.strict ? texts : undefined;
			const decimals = texts ? undefined : writtenTexts(rows, column);
			if (decimals) {
				const sum = sumOfDecimalTexts(decimals);
				return fn === 'sum' ? sum : Number(sum) / decimals.length;
			}
			const nums = values
				.map((v) =>
					texts
					&& (texts.kind !== 'number'
						|| (strict && typeof v !== 'number' && typeof v !== 'bigint'))
						? texts.read(v)
						: (exactAmountOf(amountBeside(v)) ?? texts?.read(v))
				)
				.filter((n) => n !== undefined);
			if (nums.length === 0) return undefined;
			// The decimals as written, integers past 2^53 exact, the two mixed too (exactTotal).
			const sum = exactTotal(nums);
			return fn === 'sum' ? sum : Number(sum) / nums.length;
		}
		case 'min':
		case 'max': {
			if (values.length === 0) return undefined;
			if (
				!texts
				&& !reads.dates
				&& values.every((v) => typeof v === 'number')
			) {
				let m = values[0];
				for (const v of values) if (fn === 'min' ? v < m : v > m) m = v;
				return m;
			}
			const versions = versionsRank(rows, column);
			const ranked = values.flatMap((v) => {
				const key = rankKey(v, reads, versions);
				return key ? [{ v, key }] : [];
			});
			if (ranked.length === 0) return undefined;
			let best = ranked[0];
			for (const r of ranked) {
				const c = compareKeys(r.key, best.key);
				if (fn === 'min' ? c < 0 : c > 0) best = r;
			}
			return best.v;
		}
		default:
			return statistic(values, fn, reads);
	}
}

/**
 * Writes a column's amounts as text, when a cell's number was written with more digits than its double
 * holds (written-digits.ts): those as written, the rest as their numbers spell them. Undefined, as for
 * nearly every column, when no cell's were.
 */
function writtenTexts(rows: Row[], column: string): string[] | undefined {
	if (!anyWritten()) return undefined;
	let any = false;
	const texts: string[] = [];
	for (const r of rows) {
		const written = writtenAt(r.cells, column);
		if (written !== undefined) {
			any = true;
			texts.push(written);
			continue;
		}
		const n = exactAmountOf(r.cells[column]);
		if (n !== undefined) texts.push(String(n));
	}
	return any ? texts : undefined;
}

/** Lists the totals that read amounts only: what else a cell holds is left out of them. */
const AMOUNT_TOTALS = new Set<Aggregate>([
	'sum',
	'avg',
	'stdev',
	'range',
	'p90',
	'p95',
	'p99'
]);

/** Caps how many distinct left-out values a total names (LeftOut.values). */
export const LEFT_OUT_NAMED = 3;

/** Caps how many characters of each left-out value a total names, so a long text doesn't stretch its tooltip. */
export const LEFT_OUT_LENGTH = 40;

/** Describes the filled cells a total leaves out: how many, and which values they hold. */
export interface LeftOut {
	count: number;
	/** Counts the column's filled cells, the ones left out among them. */
	of: number;
	/** Holds the first few distinct values left out, as written, in row order: on one line, a long one cut short. */
	values: string[];
	/** Counts the distinct values left out beyond `values`. */
	more: number;
}

/** Tells whether a cell holds a value: not an empty one, nor a word exporters write for none (`N/A`). */
export const holdsValue = (v: unknown) =>
	!isEmpty(v) && !(typeof v === 'string' && MISSING.has(v.trim()));

/** Finds what `fn` counts a cell by (see aggregate); undefined for a count, which takes every one. */
function counterOf(
	rows: Row[],
	column: string,
	fn: Aggregate,
	reads: ColumnReads
): ((v: unknown) => boolean) | undefined {
	const read = amountReader(reads);
	const isAmount = (v: unknown) => read(v) !== undefined;
	if (AMOUNT_TOTALS.has(fn)) return isAmount;
	if (fn === 'median') {
		if (!reads.dates && rows.some((r) => isAmount(r.cells[column])))
			return isAmount;
		const date = reads.dates ?? readDateAlone;
		return (v) => date(v) !== undefined;
	}
	if (fn === 'min' || fn === 'max') {
		const versions = versionsRank(rows, column);
		return (v) => rankKey(v, reads, versions) !== undefined;
	}
	return undefined;
}

/**
 * Finds the column's filled cells `fn` leaves out (see aggregate): a sum, an average or a figure of
 * how they spread those that aren't amounts; the smallest, the largest and a median those that are no
 * dates either; a count none. A formula without a saved result is left out too. Undefined when it leaves none out. `reads` as for aggregate.
 */
export function leftOutOf(
	rows: Row[],
	column: string,
	fn: Aggregate,
	reads: ColumnReads
): LeftOut | undefined {
	const counts = counterOf(rows, column, fn, readsOver(reads, rows));
	if (!counts) return undefined;
	const kind = reads.looks && countedKind(rows, column, reads.looks);
	let of = 0;
	let count = 0;
	const distinct = new Set<ValueText>();
	for (const r of rows) {
		const own = r.cells[column];
		const v =
			holdsValue(own) || reads.source === undefined
				? own
				: r.cells[reads.source];
		const formula = holdsValue(v) ? undefined : formulaAt(r.cells, column);
		if (formula === undefined && !holdsValue(v)) continue;
		of++;
		if (counts(own) && (!kind || kind(r))) continue;
		count++;
		distinct.add(valueText(formula ?? v));
	}
	if (!count) return undefined;
	const values = [...distinct]
		.slice(0, LEFT_OUT_NAMED)
		.map((v) => shorten(oneLine(v), LEFT_OUT_LENGTH));
	return { count, of, values, more: distinct.size - values.length };
}

/**
 * Finds a column's first number, in its row: what its totals and ticks are formatted like (formatDerived). A
 * column whose texts state amounts and that has none gives the first text its figures count, `PT45M`.
 */
export function sampleOf(
	all: Row[],
	column: ColumnKey,
	reads: ColumnReads
): Sample | undefined {
	const kind = reads.looks && countedKind(all, column, reads.looks);
	const rows = kind ? all.filter(kind) : all;
	const { amounts, dates } = readsOver(reads, rows);
	const counted = (type: 'number' | 'string') => (x: Row) => {
		const v = x.cells[column];
		return (
			typeof v === type
			&& (!amounts || amounts.read(v) !== undefined)
			&& (!dates || dates(v) !== undefined)
		);
	};
	const text = counted('string');
	// Plain digits may show as text beside grouped numbers: they say nothing of how a figure shows.
	const texts = () =>
		rows.find((x) => text(x) && !isDigits(x.cells[column] as string))
		?? rows.find(text);
	// An amount with its currency says how a figure shows, over a plain number a formula gave beside it.
	const r =
		rows.find((x) => ownCurrency(x, column, { amounts }))
		?? rows.find(counted('number'))
		?? (amounts && texts());
	const options =
		reads.looks
		&& typeof r?.cells[column] === 'number'
		&& figureOptions(rows, column, reads.looks.fieldOptions);
	return (
		r && {
			value: r.cells[column],
			parent: r.cells,
			...(options && { options })
		}
	);
}

/**
 * Counts the decimals a column's amounts are written with where its cells are text, the most any has:
 * `10.50` beside `about 20` is 2. Undefined where a cell holds a number, or none has decimals.
 */
export function textDecimalsOf(
	rows: Row[],
	column: ColumnKey,
	reads: ColumnReads
): number | undefined {
	let most = 0;
	for (const r of rows) {
		const v = r.cells[column];
		if (typeof v === 'number') return undefined;
		// Three digits after a dot that groups are no decimals.
		const n = typeof v === 'string' ? amountIn(v) : undefined;
		if (n !== undefined && amountReader(reads)(v) === n)
			most = Math.max(most, decimalPlacesIn(v as string));
	}
	return most || undefined;
}

/** Finds a column's first number as sampleOf does, and its most precise one for a total's digits. */
export function totalSampleOf(
	rows: Row[],
	column: ColumnKey,
	reads: ColumnReads
): Sample | undefined {
	const first = sampleOf(rows, column, reads);
	const kind = reads.looks && countedKind(rows, column, reads.looks);
	return (
		first && {
			...first,
			finest: () => {
				const texts = reads.amounts;
				if (texts && texts.kind !== 'number') return undefined;
				let best: Sample | undefined;
				let most = -1;
				for (const { cells } of kind ? rows.filter(kind) : rows) {
					const v = cells[column];
					const n = moneyOf(v)?.amount ?? (texts ? texts.read(v) : amountIn(v));
					if (n === undefined) continue;
					const d = ownDecimals(n);
					if (d > most) {
						most = d;
						best = { value: moneyOf(v) ? v : n, parent: cells };
					}
				}
				return best;
			},
			precise: () => {
				let best: Row | undefined;
				let most = 0;
				for (const r of kind ? rows.filter(kind) : rows) {
					const v = r.cells[column];
					const n = typeof v === 'string' ? amountIn(v) : v;
					if (typeof n !== 'number' || Number.isInteger(n)) continue;
					const d = ownDecimals(n);
					if (d > most) [best, most] = [r, d];
				}
				return best && { value: best.cells[column], parent: best.cells };
			},
			share: (is) => {
				let having = 0;
				let all = 0;
				for (const { cells } of rows) {
					const n = amountIn(cells[column]);
					if (n === undefined) continue;
					all++;
					if (is(n, cells)) having++;
				}
				return all && having / all;
			}
		}
	);
}

/** Adds to a column's options what the app settled of it, noting that it did and by what (FieldOptions.settledBy). */
const settledAs = (
	given: FieldOptions | undefined,
	settled: FieldOptions,
	by: SettledBy
): FieldOptions => ({
	...given,
	...settled,
	settledBy: {
		...given?.settledBy,
		...Object.fromEntries(Object.keys(settled).map((o) => [o, by]))
	}
});

/**
 * Settles a column of clocks on m:ss by one with hours: "45:00" beside "1:00:00" is how players
 * and YouTube write lengths, adding hours only when there are some: an option for the whole column.
 * The option as given when it states a reading already or no value tells.
 */
export function clockReadingOf(
	rows: Row[],
	column: ColumnKey,
	fieldOptions?: FieldOptions
): FieldOptions | undefined {
	if (fieldOptions?.sourceClock) return fieldOptions;
	let twoPart = false;
	let withHours = false;
	for (const r of rows) {
		const v = r.cells[column];
		if (typeof v !== 'string' || !v.includes(':')) continue;
		twoPart ||= isTwoPartClock(v);
		withHours ||= parseClock(v) !== undefined;
		if (twoPart && withHours)
			return settledAs(fieldOptions, { sourceClock: 'm:ss' }, 'values');
	}
	return fieldOptions;
}

/**
 * Settles a percentage column's scale by one value above 1, an option for the whole column. A percent
 * key goes on 0-100, so a CPU percent of 0.4 beside 3 reads 0.4%, not 40%. A key read as a fraction of
 * one (`probability`, `conversionRate`) isn't one, so the column shows as written: 0.8 beside 3.5 never
 * reads 80% beside 3.5. Returns the options as given when they state a scale or another format, or no value tells.
 */
export function percentScaleOf(
	rows: Row[],
	column: ColumnKey,
	o: FormatOptions,
	fieldOptions?: FieldOptions
): FieldOptions | undefined {
	const format = fieldOptions?.format;
	if (fieldOptions?.sourceUnit || (format && format !== 'percent'))
		return fieldOptions;
	/** Gives the scale the key alone reads such a number on. */
	const byName = (n: number) =>
		formatValue(String(column), n, undefined, o, {
			...fieldOptions,
			format: undefined
		}).scale;
	// Under a stated format a value above 1 settles the others only where the name says percent too: growth of 1.3
	// beside 0.05 is 130%, and 0.05% would be wrong without a word.
	if (
		byName(2) !== 'percent'
		&& (format === 'percent' || byName(0.5) !== 'fraction')
	)
		return fieldOptions;
	const numberWhere = (test: (n: number) => boolean) =>
		rows.find((x) => {
			const v = x.cells[column];
			if (typeof v === 'string')
				return NUMERIC_STRING.test(v) && test(Number(v));
			return typeof v === 'number' && test(v);
		});
	const scaleOf = (r: Row | undefined) =>
		r
		&& formatValue(String(column), r.cells[column], r.cells, o, fieldOptions)
			.scale;
	const big = numberWhere((n) => Math.abs(n) > 1);
	if (!big) return fieldOptions;
	if (scaleOf(big) === 'percent')
		return settledAs(fieldOptions, { sourceUnit: 'percent' }, 'values');
	return scaleOf(numberWhere((n) => Math.abs(n) <= 1)) === 'fraction'
		? settledAs(fieldOptions, { format: 'number' }, 'values')
		: fieldOptions;
}

/** Holds how many rows are looked at for the names of a table's columns. */
const NAMED_BY = 50;
/** Lists the letters clothes' sizes end a name in, `stock_s` beside `stock_m`: that `s` is small. */
const OTHER_SIZES: ReadonlySet<string> = new Set(['xs', 'm', 'l', 'xl', 'xxl']);

/**
 * Settles a column of numbers whose name ends in `s` as seconds, where another column's name states a unit of time:
 * `pause_s` beside `wait_ms`. Alone, the letter says too little.
 */
function secondsOf(
	rows: Row[],
	column: ColumnKey,
	fieldOptions?: FieldOptions
): FieldOptions | undefined {
	if (fieldOptions?.format && fieldOptions.format !== 'duration')
		return fieldOptions;
	if (fieldOptions?.sourceUnit || fieldOptions?.currency) return fieldOptions;
	const words = wordsOf(column, fieldOptions);
	if (words.length < 2 || words.at(-1) !== 's' || words.includes('size'))
		return fieldOptions;
	if (!rows.some((r) => typeof r.cells[column] === 'number'))
		return fieldOptions;
	const own = words.slice(0, -1).join(' ');
	const names = new Set(
		rows.slice(0, NAMED_BY).flatMap((r) => Object.keys(r.cells))
	);
	let timed = false;
	for (const name of names) {
		const others = keyWords(name);
		if (
			OTHER_SIZES.has(others.at(-1) ?? '')
			&& others.slice(0, -1).join(' ') === own
		)
			return fieldOptions;
		timed ||= statedTimeUnit(others) !== undefined;
	}
	return timed
		? settledAs(
				fieldOptions,
				// A format that was stated stays the reader's.
				{
					...(!fieldOptions?.format && { format: 'duration' }),
					sourceUnit: 's'
				},
				'name'
			)
		: fieldOptions;
}

/** Settles a column of versions some of which could be IP addresses, `1.2.3.4` beside `1.2.3`, as versions. */
function versionsOf(
	rows: Row[],
	column: ColumnKey,
	fieldOptions?: FieldOptions
): FieldOptions | undefined {
	if (fieldOptions?.format) return fieldOptions;
	const mayBe = rows.some((r) => {
		const v = r.cells[column];
		return typeof v === 'string' && isAddress(v);
	});
	return mayBe && textsOf(rows, column, fieldOptions).versions
		? settledAs(fieldOptions, { format: 'version' }, 'values')
		: fieldOptions;
}

/**
 * Gives the options a column shows with, once its values settle how it reads as a whole: the scale of its
 * percentages (percentScaleOf), whether its clocks count minutes (clockReadingOf), whether its `1.2.3.4` is a
 * version (versionsOf). A multiplier goes where the rows hold no number for it to scale. Cells that each show their
 * own way settle nothing: 79,195 beside 6% says nothing of how the percentages count. `rows` are all of the
 * table's, so the same column reads one way whatever its first rows hold.
 */
export const settledOptions = (
	rows: Row[],
	column: ColumnKey,
	o: FormatOptions,
	fieldOptions?: FieldOptions
): FieldOptions | undefined =>
	settledByCells(rows, column, o, secondsOf(rows, column, fieldOptions));

/** Settles what a column's own cells tell of it (settledOptions). */
const settledByCells = (
	rows: Row[],
	column: ColumnKey,
	o: FormatOptions,
	fieldOptions?: FieldOptions
): FieldOptions | undefined => {
	if (
		anyCellLooks()
		&& rows.some((r) => cellLook(r.cells, column, fieldOptions)?.format)
	)
		return fieldOptions;
	return withoutIdleMultiplier(
		rows,
		column,
		versionsOf(
			rows,
			column,
			clockReadingOf(
				rows,
				column,
				percentScaleOf(
					rows,
					column,
					o,
					withMoneyMarks(rows, column, fieldOptions)
				)
			)
		)
	);
};

/**
 * Lists the primitive fields whose value is the same in every row, e.g. a shared `currency`.
 * Used as the "parent" when formatting an aggregate, so sibling options apply only when they hold. Rows that are all
 * Stripe's objects stay known for them.
 */
export function commonFields(rows: Row[]): Record<string, unknown> {
	if (rows.length === 0) return {};
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(rows[0].cells)) {
		if (!isPrimitive(v)) continue;
		if (rows.every((r) => r.cells[k] === v)) setOwn(out, k, v);
	}
	if (out.object !== undefined && rows.every((r) => isStripeObject(r.cells)))
		Object.assign(out, { [FROM_STRIPE]: true });
	return out;
}

export interface Histogram {
	/** Holds the bin edges; bin i covers [edges[i], edges[i + 1]), the last bin includes its upper edge. */
	edges: number[];
	counts: number[];
	/** Marks integer data in bins one unit wide: each bin is a single value, labeled under its bar. */
	discrete: boolean;
}

/** Finds a round step near `raw`: 1, 2 or 5 times a power of ten, so bin edges read as round numbers. */
export function niceStep(raw: number): number {
	const p = 10 ** Math.floor(Math.log10(raw));
	const f = raw / p;
	return ([1, 2, 5].find((s) => f <= s) ?? 10) * p;
}

/**
 * Bins finite numbers into round-edged buckets. The bin count follows the square-root rule,
 * clamped to 5–30; integer data never gets bins narrower than 1.
 */
export function histogram(
	values: number[],
	maxBins = 30
): Histogram | undefined {
	const nums = values.filter((v) => Number.isFinite(v));
	const range = extent(nums);
	if (!range) return undefined;
	const { min, max } = range;
	const ints = nums.every(Number.isInteger);
	if (min === max)
		return {
			edges: [min, min + 1],
			counts: [nums.length],
			discrete: ints
		};
	const target = Math.min(
		maxBins,
		Math.max(5, Math.round(Math.sqrt(nums.length)))
	);
	let step = niceStep((max - min) / target);
	if (ints) step = Math.max(1, Math.round(step));
	const start = Math.floor(min / step) * step;
	// The max lands in the last bin even when it sits exactly on the top edge.
	const bins = Math.max(1, Math.ceil((max - start) / step + 1e-9));
	const edges = Array.from(
		{ length: bins + 1 },
		(_, i) => +(start + i * step).toPrecision(12)
	);
	const counts = new Array(bins).fill(0);
	for (const v of nums)
		counts[Math.min(bins - 1, Math.floor((v - start) / step))]++;
	return {
		edges,
		counts,
		discrete: ints && step === 1
	};
}

export const GROUP_COUNT = columnKey(internalKey('count'));
export const GROUP_ROWS = columnKey(internalKey('rows'));
/** Builds the column key for a count/distinct per group, kept apart so it isn't formatted like its source. */
export const groupAggKey = (fn: Aggregate, column: string) =>
	columnKey(internalKey(`${fn}:${column}`));

/**
 * Builds one row per distinct value of `column`, largest group first. Each group row holds the value,
 * a count, the chosen aggregates, and its member rows. The count is in the cells but not the columns:
 * the member rows' cell says how many. Sum/avg/min/max keep the source column's
 * key so they format the same way; fields every member shares (e.g. `currency`) ride along so
 * sibling-aware formatting still applies.
 */
export function groupRows(
	rows: Row[],
	column: string,
	aggregates: [string, Aggregate][],
	/** Gives what reads a column's cells, for the figures over it. */
	readsOf: (c: string) => ColumnReads,
	/** Groups by period instead of value (see buckets.ts): in key order, shown by label. */
	by?: {
		key: (v: unknown) => string | undefined;
		label: (key: string) => string;
		/** Names the group of what is in no period: empty cells and texts that are no date. */
		none: string;
	}
): { columns: ColumnKey[]; rows: Row[] } {
	const groups = new Map<string, Row[]>();
	for (const r of rows) {
		const k = by ? (by.key(r.cells[column]) ?? '') : valueText(r.cells[column]);
		let g = groups.get(k);
		if (!g) groups.set(k, (g = []));
		g.push(r);
	}
	const aggColumns = aggregates
		.filter(([c]) => c !== column)
		.map(
			([c, fn]) =>
				[
					c,
					fn,
					fn === 'count' || fn === 'distinct' ? groupAggKey(fn, c) : c,
					readsOf(c)
				] as const
		);
	// Periods read in time order, with no date last; values largest group first.
	const entries = [...groups].sort(
		by
			? ([a], [b]) => Number(a === '') - Number(b === '') || order(a, b)
			: ([, a], [, b]) => b.length - a.length
	);
	const valueOf = (k: string, members: Row[]) => {
		if (!by) return own(members[0].cells, column) ?? null;
		return k ? by.label(k) : by.none;
	};
	const out: Row[] = entries.map(([k, members]) => {
		const cells: Record<string, unknown> = {
			...commonFields(members),
			[column]: valueOf(k, members),
			[GROUP_COUNT]: members.length
		};
		for (const [c, fn, key, reads] of aggColumns)
			setOwn(
				cells,
				key,
				key === c
					? asCell(
							inCurrencyOf(members, c, aggregate(members, c, fn, reads), reads),
							readsOver(reads, members)
						)
					: (aggregate(members, c, fn, reads) ?? null)
			);
		cells[GROUP_ROWS] = members.map((m) => m.cells);
		// A period's label names it in headings; it's as unique as its key.
		const name = by ? k && by.label(k) : valueText(members[0].cells[column]);
		return { key: name || internalKey('empty'), cells };
	});
	return {
		columns: [
			columnKey(column),
			...aggColumns.map(([, , key]) => columnKey(key)),
			GROUP_ROWS
		],
		rows: out
	};
}

/** Writes RFC 4180 CSV. Exports raw values so the file round-trips; nested values become JSON. */
export const toCsv = (
	columns: readonly ColumnKey[],
	headers: readonly Label[],
	rows: Row[]
) => delimited(columns, headers, rows, csvCell, ',', '\r\n');

/** Writes rows of values as RFC 4180 CSV, the first row the header, written as toCsv writes a table. */
export const rowsToCsv = (rows: readonly (readonly unknown[])[]) =>
	`${rows.map((r) => line(r, csvCell, ',')).join('\r\n')}\r\n`;

/**
 * Writes a value as a CSV field: a missing value as an empty field, an empty string as `""`, so the
 * two read back apart, as PostgreSQL writes them (`COPY … CSV`).
 */
function csvCell(v: unknown): string {
	if (v === null || v === undefined) return '';
	if (v === '') return '""';
	return csvField(exportText(v));
}

function delimited(
	columns: readonly ColumnKey[],
	headers: readonly string[],
	rows: Row[],
	cell: (v: unknown) => string,
	separator: string,
	eol: string
): string {
	const lines = [line(headers, cell, separator)];
	for (const row of rows)
		lines.push(
			line(
				columns.map((c) => row.cells[c]),
				cell,
				separator
			)
		);
	return lines.join(eol) + eol;
}

const line = (
	values: readonly unknown[],
	cell: (v: unknown) => string,
	separator: string
) => values.map(cell).join(separator);

/**
 * Writes a cell for an exported file or a copy: its raw text, and `-0` as written (`String(-0)` is
 * `"0"`; valueText keeps that, so filters and groups take `-0` and `0` as one value).
 */
/** Writes a value as CSV and the other copies as written take it: nested values as JSON. */
export const exportText = (v: unknown) =>
	Object.is(v, -0) ? '-0' : valueText(v);

/**
 * Writes one column's values for pasting elsewhere (a list of order IDs into a query or a ticket):
 * raw text, empty cells left out, joined by `separator`.
 */
export function columnText(
	rows: Row[],
	column: ColumnKey,
	separator: string
): string {
	const out: string[] = [];
	for (const r of rows) {
		const v = r.cells[column];
		if (isEmpty(v)) continue;
		out.push(exportText(v));
	}
	return out.join(separator);
}

/**
 * Writes tab-separated rows for the clipboard: spreadsheets split tabs into cells on paste (commas they
 * don't). Tabs and line breaks inside a value become spaces so a cell stays one cell.
 */
export const toTsv = (
	columns: readonly ColumnKey[],
	headers: readonly Label[],
	rows: Row[]
) =>
	delimited(
		columns,
		headers,
		rows,
		(v) => exportText(v).replace(/[\t\r\n]+/g, ' '),
		'\t',
		'\n'
	);
