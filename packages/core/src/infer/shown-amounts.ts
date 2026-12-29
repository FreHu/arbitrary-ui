// Reads the amounts a column writes as text as its cells show them: `"9.50"` under `price`, `PT45M`, `9%`,
// `1,234.50`. Whatever counts with such a cell (a formula, a total, a filter, a chart) reads it here, as
// shownTimes does for dates, so it counts what the cell shows. Text the cell shows as text has no amount:
// an area code, a ZIP, `6,420`, which reads two ways, and anything forced to text.
import type { FieldOptions } from './aui';
import { finiteNumber, isEmpty, NUMERIC_STRING } from './guards';
import { stringify } from './json';
import type { Row } from './shape';
import {
	certain,
	multiplierOf,
	shownNumber,
	numberInFile
} from './values/multiplier';
import { unitConverter, unitKind, type Converter } from './values/unit-table';
import { formatValue, type Kind } from './values';
import { parseDuration } from './values/durations';
import { columnUnit } from './values/column-unit';
import {
	amountIn,
	currencyBeside,
	currencyIn,
	moneyOf,
	namesAmount,
	scaleIn,
	statesCurrency,
	statesScale,
	wholeAmount,
	type WholeAmount
} from './values/money';
import { PRICE_WORDS } from './values/markets';
import { cellLook, withLook } from './values/cell-looks';
import { isAddress, isDottedVersion, namesNoAddress } from './values/ip';
import {
	isUnread,
	mayBeMoney,
	mayWriteAmount,
	moneyMarks,
	writtenAmount
} from './values/numerals';
import { dateReader, mayWriteDate } from './values/dates';
import { MISSING_WORDS } from './missing-words';
import { wordsOf } from './keys';

/**
 * Picks the one kind that stands for cells of several, where a single answer is needed: a total, the scale of a
 * chart, how a column is called and lines up. It is the kind most of them have, the first in the list of equals;
 * undefined for no cells. Whoever asks says what it leaves out.
 */
export function mainKind<K>(counts: readonly (readonly [K, number])[]) {
	let main: readonly [K | undefined, number] = [undefined, 0];
	for (const one of counts) if (one[1] > main[1]) main = one;
	return main[0];
}

/** Holds the amount a cell's text shows. */
export interface ShownAmount {
	/** Holds the number: as written, or a duration's milliseconds where the text states its length (`span`). */
	n: number;
	/** Says the text states a length of time (`PT45M`, `1:05:00`), whatever unit the column's numbers count in. */
	span?: true;
	/** Says the length has months or years, so `n` is only an estimate. */
	calendar?: true;
	/** Says the text states a percentage (`9%`). */
	percent?: true;
	/** Names the currency of an amount of money, as the cell shows it. */
	currency?: string;
	/** Says `+` joins the text: a grouped number in a column of plain digits, whose cells join. */
	joins?: true;
}

/** Reads a cell's text as the amount the cell shows; undefined where it shows none. `cells` is its row. */
export type AmountReader = (
	text: string,
	cells: Record<string, unknown>
) => ShownAmount | undefined;

/** Lists the kinds a cell can show whose values add up. */
const AMOUNTS: ReadonlySet<Kind> = new Set<Kind>([
	'number',
	'money',
	'percent',
	'bytes',
	'duration'
]);

/** Names the ways text writes an amount. */
type Writing = 'digits' | 'grouped' | 'percent' | 'span';

/** Reads a text that may write an amount, whatever the column is called; undefined for any other, most at their first character. */
function written(
	s: string,
	fieldOptions: FieldOptions | undefined
): [Writing | 'objects', ShownAmount] | undefined {
	if (!mayWriteAmount(s)) return undefined;
	// Digits that don't read as the file writes them are text. `1.420` is a thousand where a dot groups.
	const { marks } = fieldOptions ?? {};
	const grouped = marks && 'dot' in marks && marks.dot === 'group';
	if (NUMERIC_STRING.test(s) && !(grouped && s.includes('.')))
		return isUnread(s, fieldOptions) ? undefined : ['digits', { n: Number(s) }];
	const amount = writtenAmount(s, marks);
	if (amount && !isUnread(s, fieldOptions)) {
		const { n, kind, currency } = amount;
		if (currency) return ['objects', { n, currency }];
		return kind === 'percent'
			? ['percent', { n, percent: true }]
			: ['grouped', { n }];
	}
	const span = parseDuration(s, true, { twoPart: fieldOptions?.sourceClock });
	return (
		span && [
			'span',
			{
				n: span.ms,
				span: true,
				...(span.calendar !== undefined && { calendar: true as const })
			}
		]
	);
}

/** Tells digits with a zero before them, which name something: an area code, never an amount. */
const ZERO_FIRST = /^-?0\d/;

const MISSING: ReadonlySet<string> = new Set(MISSING_WORDS);

/** Holds how many cells written one way are asked what they show as. */
const ASKED = 64;

/** Keeps cells spread evenly over all it is given, whatever their number and order: `ASKED` of them, up to twice that. */
class Spread {
	cells: [unknown, Record<string, unknown>][] = [];
	count = 0;
	#step = 1;
	add(s: unknown, parent: Record<string, unknown>) {
		if (this.count++ % this.#step) return;
		this.cells.push([s, parent]);
		if (this.cells.length < 2 * ASKED) return;
		this.cells = this.cells.filter((_, i) => i % 2 === 0);
		this.#step *= 2;
	}
}

/**
 * Says what a column's texts are, told from every one of its cells: a column has one type, whichever row
 * shows it.
 */
export interface ColumnTexts {
	/**
	 * Counts the cells by what they are: numbers, money objects, dates written as text (`days` those with no time),
	 * other texts, the texts of digits, and those of each other writing that the cells show as amounts.
	 */
	counts: Record<CellClass | 'days', number>;
	/** Says which cell is counted as what. */
	classOf: (v: unknown) => CellClass;
	/** Says what most of its numbers show as, and its texts of digits. */
	numbersShow: Kind | undefined;
	digitsShow: Kind | undefined;
	/** Says which ways of writing an amount its cells show as one. */
	shows: Record<Writing, boolean>;
	/** Counts the filled cells. */
	filled: number;
	/** Says some of its texts write their currency themselves (`$9.50`): they count among the money objects. */
	statesCurrency: boolean;
	/** Says most of its texts are grouped numbers, or amounts beside a currency: revenue under `rev`, no revision. */
	money: boolean;
	/** Says its texts are IP addresses: an option says so, or one of them is, and its name and the others say nothing else. */
	addresses: boolean;
	/** Says some of its texts could be IP addresses and are something else: versions, as its name, an option or the others say. */
	versions: boolean;
	/** Reads a cell's text as the amount the column's cells show; undefined where they show none. */
	read: AmountReader;
}

/** Names what a cell is, by how it is written. */
export type CellClass =
	| 'numbers'
	| 'objects'
	| 'dates'
	| 'texts'
	| 'booleans'
	| 'lists'
	| 'records'
	| Writing;

/** Hands a column's cells to `visit` one by one, each with the record it is in. */
export type CellWalk = (
	visit: (v: unknown, parent: Record<string, unknown>) => void
) => void;

/** Tells an ISO duration by its start, without working it out: a million of them take a third of a second. */
const ISO_SPAN = /^-?PT\d/;

const isClock = (span: string) => span.includes(':');

/** Works out what a column's texts are, from its cells. */
export function columnTexts(
	key: string,
	fieldOptions: FieldOptions | undefined,
	eachCell: CellWalk
): ColumnTexts {
	const spread: Record<Writing | 'numbers' | 'clock', Spread> = {
		numbers: new Spread(),
		digits: new Spread(),
		grouped: new Spread(),
		percent: new Spread(),
		span: new Spread(),
		// A clock is a length or a time of day, as the others say; `PT45M` is a length by itself.
		clock: new Spread()
	};
	// A value the options name (`{ "1": "Paid" }`) is a code.
	const named = (s: string) =>
		!!fieldOptions?.values && Object.hasOwn(fieldOptions.values, s);
	const words = wordsOf(key, fieldOptions);
	const readDate = dateReader([], fieldOptions);
	const classOf = (v: unknown): CellClass => {
		if (typeof v === 'number' || typeof v === 'bigint') return 'numbers';
		if (typeof v === 'string') {
			const way = ISO_SPAN.test(v) ? 'span' : written(v, fieldOptions)?.[0];
			if (way && !named(v)) return way;
			return mayWriteDate(v) && readDate(v) ? 'dates' : 'texts';
		}
		if (typeof v === 'boolean') return 'booleans';
		if (Array.isArray(v)) return 'lists';
		return amountIn(v) === undefined ? 'records' : 'objects';
	};
	const counts = {
		...{ objects: 0, dates: 0, days: 0, texts: 0 },
		...{ booleans: 0, lists: 0, records: 0 }
	};
	let texts = 0;
	let stating = false;
	let filled = 0;
	let addresses = 0;
	let dotted = 0;
	eachCell((v, parent) => {
		if (isEmpty(v)) return;
		filled++;
		const kind = classOf(v);
		if (kind === 'span' && isClock(v as string)) spread.clock.add(v, parent);
		else if (kind in spread) spread[kind as Writing].add(v, parent);
		else counts[kind as 'texts']++;
		if (typeof v !== 'string') return;
		stating ||= kind === 'objects';
		if (kind === 'dates') {
			// Written with a time, one is longer, but for `/Date(ms)/`.
			if (v.startsWith('/') ? !readDate(v)?.time : v.length < 12) counts.days++;
		} else if (kind === 'texts') {
			if (isAddress(v)) addresses++;
			else if (isDottedVersion(v)) dotted++;
			if (MISSING.has(v)) return;
		}
		texts++;
	});
	const format = fieldOptions?.format;
	const ofAddresses = format
		? format === 'ip'
		: addresses > dotted && !namesNoAddress(wordsOf(key, fieldOptions));
	const kinds = (way: keyof typeof spread) =>
		spread[way].cells
			.filter(([s]) => way !== 'digits' || !ZERO_FIRST.test(s as string))
			.map(([s, parent]) => formatValue(key, s, parent, {}, fieldOptions).kind);
	const mostOf = (of: Kind[]) =>
		mainKind(
			[...new Set(of)].map(
				(k) => [k, of.filter((x) => x === k).length] as const
			)
		);
	/** Tells whether half of the cells written one way, or more, show as `is` says: one odd cell decides nothing. */
	const half = (of: Kind[], is: (k: Kind) => boolean) =>
		of.length > 0 && of.filter(is).length * 2 >= of.length;
	const isAmount = (k: Kind) => AMOUNTS.has(k);
	const [digits, grouped] = [kinds('digits'), kinds('grouped')];
	const shown: Record<Writing | 'clock', boolean> = {
		digits: half(digits, isAmount),
		grouped: half(grouped, isAmount),
		percent: half(kinds('percent'), isAmount),
		span: half(kinds('span'), (k) => k === 'duration'),
		clock: half(kinds('clock'), (k) => k === 'duration')
	};
	// Where half of the cells are lengths by themselves, a clock is one too.
	shown.clock ||= shown.span && spread.span.count * 2 >= filled;
	const count = (way: keyof typeof shown) =>
		shown[way] ? spread[way].count : 0;
	// Exporters leave a separator out of amounts under a thousand: `950.00` among `1,234.50` is one too, where
	// most texts are grouped. One `1,234.50` among codes says nothing of them, and joins as they do.
	const mostGrouped = count('grouped') > 0 && count('grouped') * 2 >= texts;
	const joins =
		!shown.digits && !mostGrouped && spread.digits.count > count('grouped');
	shown.digits ||= mostGrouped;
	const money = [...digits, ...grouped].includes('money');
	return {
		classOf,
		numbersShow: mostOf(kinds('numbers')),
		digitsShow: mostOf(digits),
		shows: shown,
		counts: {
			numbers: spread.numbers.count,
			...counts,
			// A total counts them whatever the cells show (amountIn).
			digits: spread.digits.count,
			grouped: count('grouped'),
			percent: count('percent'),
			span: count('span') + count('clock')
		},
		filled,
		statesCurrency: stating,
		money: mostGrouped || half([...digits, ...grouped], (k) => k === 'money'),
		addresses: ofAddresses,
		// Beside amounts, such as revenue under `rev`, they say nothing of the column.
		versions:
			addresses > 0
			&& !ofAddresses
			&& !count('grouped')
			&& !count('percent')
			&& !count('span')
			&& !count('clock'),
		read(s, parent) {
			const found = written(s, fieldOptions);
			if (!found || named(s)) return undefined;
			const [way, amount] = found;
			// It says its currency by itself: which dollar, its row may say.
			if (way === 'objects')
				return {
					...amount,
					currency: currencyBeside(amount.currency, words, parent, fieldOptions)
				};
			if (!shown[way === 'span' && isClock(s) ? 'clock' : way])
				return undefined;
			if (way === 'digits' && ZERO_FIRST.test(s)) return undefined;
			const currency =
				money && (way === 'digits' || way === 'grouped')
					? currencyIn(key, parent, fieldOptions)
					: undefined;
			if (way === 'grouped' && joins) amount.joins = true;
			return currency ? { ...amount, currency } : amount;
		}
	};
}

/** Keeps what `make` works out of a table's column, by its rows, which never change in place, then by column and options. */
export function perColumn<T>(
	make: (
		rows: readonly Row[],
		column: string,
		options: FieldOptions | undefined
	) => T
): typeof make {
	const known = new WeakMap<readonly Row[], Map<string, T>>();
	return (rows, column, options) => {
		let byColumn = known.get(rows);
		if (!byColumn) known.set(rows, (byColumn = new Map()));
		const key = `${column}\u0000${stringify(options ?? null)}`;
		let made = byColumn.get(key);
		if (made === undefined)
			byColumn.set(key, (made = make(rows, column, options)));
		return made;
	};
}

/** Adds to a column's options how its amounts with a currency are written, which only its own cells say; as given without any. */
export const withMoneyMarks = perColumn((rows, column, options) => {
	if (
		options?.marks?.money
		|| !rows.some(
			({ cells: { [column]: v } }) => typeof v === 'string' && mayBeMoney(v)
		)
	)
		return options;
	const texts = rows.flatMap(({ cells: { [column]: v } }) =>
		typeof v === 'string' && mayWriteAmount(v) ? [v] : []
	);
	const words = wordsOf(column, options);
	const money = moneyMarks(
		texts,
		options?.format === 'money'
			|| namesAmount(words, options)
			|| words.some((w) => PRICE_WORDS.has(w))
	);
	if (!money) return options;
	const marks = { ...options?.marks, money };
	const undecided =
		!(money.comma && money.dot)
		&& texts.some((s) => isUnread(s, { unread: 'two-ways', marks }));
	return {
		...options,
		marks,
		...(undecided && !options?.unread && { unread: 'two-ways' as const })
	};
});

/** Says what column `column` of a table's texts are (columnTexts), worked out once for the same rows and options. */
export const textsOf = perColumn((rows, column, fieldOptions) =>
	columnTexts(column, withMoneyMarks(rows, column, fieldOptions), (visit) => {
		for (const r of rows) visit(r.cells[column], r.cells);
	})
);

/** Lists the formats under which a number is no amount of money. */
const NO_AMOUNT: ReadonlySet<FieldOptions['format']> = new Set<
	FieldOptions['format']
>(['percent', 'duration', 'date', 'bytes', 'boolean']);

/**
 * Gives what reads the amount of money a cell of a column shows, from the cells of its row: in its currency's own
 * unit, 12.5 for the 1250 of `total_cents`, with its currency where one is stated. Undefined for a cell that shows
 * no such number. What converts, compares or labels amounts in the units the reader sees takes them here; the
 * figures over a column count in the file's numbers (textAmounts).
 */
export function cellAmounts(
	rows: readonly Row[],
	column: string,
	given: FieldOptions | undefined
): (cells: Record<string, unknown>) => WholeAmount | undefined {
	const ofColumn = withoutIdleMultiplier(
		rows,
		column,
		withMoneyMarks(rows, column, given)
	);
	const words = wordsOf(column, ofColumn);
	const priced = words.some((w) => PRICE_WORDS.has(w));
	/** Reads a text as the amount it writes, whatever scale its key states. */
	const written = (text: string, cells: Record<string, unknown>) => {
		if (isUnread(text, ofColumn)) return undefined;
		const n = amountIn(text);
		if (n !== undefined || !mayWriteAmount(text)) return n;
		const amount = textsOf(rows, column, ofColumn).read(text, cells);
		return amount?.span || amount?.percent ? undefined : amount?.n;
	};
	return (cells) => {
		const v = cells[column];
		const own = cellLook(cells, column, ofColumn);
		const options = own ? withLook(ofColumn, own) : ofColumn;
		const format = options?.format;
		if (NO_AMOUNT.has(format)) return undefined;
		const money = moneyOf(v);
		if (money) return { ...money, amount: shownNumber(money.amount, options) };
		const text = typeof v === 'string';
		const number = text ? written(v, cells) : finiteNumber(v);
		if (number === undefined) return undefined;
		if (text && statesCurrency(v, options))
			return { amount: number, currency: currencyIn(column, cells, options) };
		const n = text ? number : shownNumber(number, options);
		// Shown as a number by an option, or under a name that says no amount, the cell has the number as it is.
		const scales = format
			? format === 'money'
			: namesAmount(words, options) || (text && priced);
		if (scales) return wholeAmount(n, words, cells, options);
		const currency = currencyIn(column, cells, options);
		return { amount: n, ...(currency && { currency }) };
	};
}

/**
 * Says how much one written number of a column stands for over `rows`: 0.01 for amounts in cents, a stated
 * `multiplier`; by currency where they differ, as yen have no cents. Undefined where each stands for itself.
 */
export function columnScale(
	rows: readonly Row[],
	column: string,
	fieldOptions: FieldOptions | undefined
): number | Record<string, number> | undefined {
	if (fieldOptions?.multiplier !== undefined) return multiplierOf(fieldOptions);
	const words = wordsOf(column, fieldOptions);
	const format = fieldOptions?.format;
	if ((format && format !== 'money') || !namesAmount(words, fieldOptions))
		return undefined;
	const { counts, statesCurrency: inTexts } = textsOf(
		rows,
		column,
		fieldOptions
	);
	// `$9.50` under `price_cents` is no cents: such a text says its unit.
	if (inTexts && !counts.numbers && !counts.digits && !counts.grouped)
		return undefined;
	const own = statesScale(words) ? scaleIn(words, undefined) : undefined;
	if (own !== undefined) return own;
	// Minor units, by the key or as Stripe sends them, are the currency's.
	if (
		words.at(-1) !== 'minor'
		&& !rows.some((r) => typeof r.cells.object === 'string')
	)
		return undefined;
	const by: Record<string, number> = {};
	for (const { cells } of rows)
		if (column in cells && !statesCurrency(cells[column], fieldOptions))
			by[currencyIn(column, cells, fieldOptions) ?? ''] = scaleIn(
				words,
				cells,
				fieldOptions
			);
	const [first = 1, ...others] = Object.values(by);
	if (others.some((s) => s !== first)) return by;
	return first === 1 ? undefined : first;
}

/** Reads and writes the amounts of a column whose cells state some of them as text. */
export interface TextAmounts {
	/**
	 * Gives a cell's amount in the unit the column's figures count in; undefined for none, and for one of another
	 * kind than the column's: beside durations, a bare number doesn't say what it counts.
	 */
	read(v: unknown): number | undefined;
	/** Writes a figure as such a cell: `PT8100S`, `54%`; a number where the texts are only grouped ones. */
	write(n: number): string | number;
	/** Says what the figures count: numbers, or what the texts state. */
	kind: 'number' | 'span' | 'percent';
	/** Names the unit the figures count in where only the texts say it: a duration counts in milliseconds. */
	unit?: 'ms' | 'percent';
	/**
	 * Says only `read` tells what a text counts: one that is no number (FieldOptions.unread), or one beside
	 * numbers a `multiplier` scales.
	 */
	strict?: true;
	/** Gives the currency a row's cell states itself, `$` as its row names it; undefined for a cell that states none. */
	currency(cells: Record<string, unknown>): string | undefined;
	/** Tells whether some of these rows' cells could be two numbers: a figure over the others would mislead. */
	undecided(rows: readonly Row[]): boolean;
	/** Says how much one of its figures stands for, where its numbers count cents beside texts that state whole amounts. */
	cents?: number;
	/** Says most of the column's cells are amounts of its kind. */
	most: boolean;
	/** Says most of the column's cells are amounts, of whatever kind. */
	amounts: boolean;
	/** Says the column has amounts of another kind than `kind` too. */
	mixed: boolean;
	/** Reads the amounts as a figure over these rows counts them: of the kind most of their cells have. */
	over(rows: readonly Row[]): TextAmounts;
	/** Gives the same reader, which keeps its kind whatever rows it is over: a chart has one scale for all its groups. */
	held(): TextAmounts;
	/** Tells whether these rows hold more amounts than dates, which `dates` reads. */
	outnumber(rows: readonly Row[], dates: (v: unknown) => unknown): boolean;
	/** Gives the number a range filter goes by: the cell's own amount, of whatever kind, 20 for `20%`. */
	within(v: unknown): number | undefined;
}

/**
 * Gives how to turn what a column's texts state, a duration's milliseconds or a percentage, into the unit its
 * options or its name state; undefined where they state none.
 */
export function toStated(
	column: string,
	fieldOptions: FieldOptions | undefined
): { span?: Converter; percent?: Converter } {
	const stated = columnUnit(column, fieldOptions)?.unit;
	const kind = stated === undefined ? undefined : unitKind(stated);
	return {
		...(kind === 'time' && { span: unitConverter('ms', stated!) }),
		...(kind === 'percent' && { percent: unitConverter('percent', stated!) })
	};
}

/**
 * Gives a column's options without a `multiplier` where its amounts are all written as text: it scales numbers,
 * and such a cell shows what is written, so what is worked out from the cells isn't scaled either.
 */
export function withoutIdleMultiplier(
	rows: readonly Row[],
	column: string,
	fieldOptions: FieldOptions | undefined
): FieldOptions | undefined {
	if (multiplierOf(fieldOptions) === undefined) return fieldOptions;
	const { counts } = textsOf(rows, column, fieldOptions);
	const written =
		counts.objects
		+ counts.digits
		+ counts.grouped
		+ counts.percent
		+ counts.span;
	return written && !counts.numbers
		? { ...fieldOptions, multiplier: undefined }
		: fieldOptions;
}

/**
 * Finds the amounts of a column whose cells show them and hold text amountIn doesn't read (`PT45M`, `9%`,
 * `1,234.50`): what a total, a filter, a sort or a chart counts such a cell by. Undefined for any other column,
 * as for nearly every one: digits as text and money objects are amountIn's.
 *
 * A figure counts one kind: durations beside numbers of no stated unit don't add up, nor percentages and
 * amounts. It is the kind most cells it is over have (`over`), numbers where as many do; a total says how many
 * cells it leaves out. What is given here is of the kind most cells of the table have.
 */
export function textAmounts(
	rows: readonly Row[],
	column: string,
	given: FieldOptions | undefined
): TextAmounts | undefined {
	const fieldOptions = withMoneyMarks(rows, column, given);
	const {
		counts,
		filled,
		read,
		statesCurrency: stating
	} = textsOf(rows, column, fieldOptions);
	const { span, percent, grouped } = counts;
	const unread = fieldOptions?.unread;
	// A multiplier scales numbers, and leaves a cell of text as written: its amount is taken unscaled.
	const unscaled =
		multiplierOf(fieldOptions) !== undefined
		&& counts.numbers > 0
		&& counts.objects + counts.digits + grouped + span + percent > 0;
	// So does a name in cents, for one that states its currency: `$5.00` beside 1999 is 500 of them.
	const inCents = stating ? columnScale(rows, column, fieldOptions) : undefined;
	const cents = !unscaled && typeof inCents === 'number' ? inCents : undefined;
	if (
		!span
		&& !percent
		&& !grouped
		&& !unread
		&& !unscaled
		&& !stating
		&& !fieldOptions?.marks
	)
		return undefined;
	const strict = !!unread || unscaled || stating || !!fieldOptions?.marks;
	const stated = toStated(column, fieldOptions);
	const none = {};
	const { marks } = fieldOptions ?? {};
	/** Says digits with a dot aren't the number a program would write. */
	const dotGroups = !!marks && 'dot' in marks && marks.dot === 'group';
	type Kinds = Record<TextAmounts['kind'], number>;
	type Amount = [kind: TextAmounts['kind'], n: number] | undefined;
	/** Holds the amount of each text, read once: a total, the cells it leaves out and its look all ask. */
	const known = new Map<string, Amount>();
	/** Gives a cell's amount in the file's numbers, and what it counts: numbers, or what a text states where the column has no unit for it. */
	const amountOf = (v: unknown): Amount => {
		if (typeof v === 'number' || typeof v === 'bigint') return found(v);
		if (typeof v !== 'string') return scaled(v);
		let amount = known.get(v);
		if (!amount && !known.has(v)) known.set(v, (amount = scaled(v)));
		return amount;
	};
	const found = (v: unknown): Amount => {
		const text = typeof v === 'string';
		if (text && isUnread(v, fieldOptions)) return undefined;
		// A total counts plain digits whatever the cells show.
		const n = text && dotGroups && v.includes('.') ? undefined : amountIn(v);
		if (n !== undefined) return ['number', n];
		const amount = text ? read(v, none) : undefined;
		if (!amount) return undefined;
		if (amount.span)
			return stated.span
				? ['number', stated.span(amount.n)]
				: ['span', amount.n];
		if (amount.percent)
			return stated.percent
				? ['number', stated.percent(amount.n)]
				: ['percent', amount.n];
		return ['number', amount.n];
	};
	const scaled = (v: unknown): Amount => {
		const [kind, n] = found(v) ?? [];
		if (!kind || n === undefined) return undefined;
		if (cents && typeof v === 'string' && statesCurrency(v, fieldOptions))
			return [kind, certain(n / cents)];
		return [kind, unscaled ? numberInFile(n, fieldOptions) : n];
	};
	const within = (v: unknown) => amountOf(v)?.[1];
	const most = ({ number, span, percent }: Kinds): TextAmounts['kind'] =>
		mainKind([
			['number', number],
			['span', span],
			['percent', percent]
		]) ?? 'number';
	const all: Kinds = {
		number:
			counts.numbers
			+ counts.objects
			+ counts.digits
			+ grouped
			+ (stated.span ? span : 0)
			+ (stated.percent ? percent : 0),
		span: stated.span ? 0 : span,
		percent: stated.percent ? 0 : percent
	};
	const mixed = Object.values(all).filter(Boolean).length > 1;
	const made: Partial<Record<TextAmounts['kind'], TextAmounts>> = {};
	const of = (kind: TextAmounts['kind']): TextAmounts => {
		const before = made[kind];
		if (before) return before;
		const amounts: TextAmounts = {
			kind,
			...(strict && { strict: true as const }),
			...(cents && { cents }),
			currency: (cells) =>
				statesCurrency(cells[column], fieldOptions)
					? currencyIn(column, cells, fieldOptions)
					: undefined,
			undecided: (some) =>
				unread === 'two-ways'
				&& some.some(
					({ cells: { [column]: v } }) =>
						typeof v === 'string' && isUnread(v, fieldOptions)
				),
			most: all[kind] > filled / 2,
			amounts: all.number + all.span + all.percent > filled / 2,
			mixed,
			over(some) {
				if (!mixed) return amounts;
				const counted: Kinds = { number: 0, span: 0, percent: 0 };
				for (const r of some) {
					const amount = amountOf(r.cells[column]);
					if (amount) counted[amount[0]]++;
				}
				return of(most(counted));
			},
			outnumber(some, dates) {
				let [date, amount] = [0, 0];
				for (const r of some) {
					const v = r.cells[column];
					if (dates(v) !== undefined) date++;
					else if (amountOf(v)) amount++;
				}
				return (
					mainKind([
						['date', date],
						['amount', amount]
					]) === 'amount'
				);
			},
			held: () => ({ ...amounts, mixed: false, over: () => amounts.held() }),
			read(v) {
				const amount = amountOf(v);
				return amount?.[0] === kind ? amount[1] : undefined;
			},
			within,
			write(n) {
				if (kind === 'span')
					return `${n < 0 ? '-' : ''}PT${certain(Math.abs(n) / 1000)}S`;
				return kind === 'percent' ? `${certain(n)}%` : n;
			},
			...(kind === 'span' && { unit: 'ms' as const }),
			...(kind === 'percent' && { unit: 'percent' as const })
		};
		return (made[kind] = amounts);
	};
	return of(most(all));
}
