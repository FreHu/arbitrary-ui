// Says what a column is, once, from all its rows and its options: what its cells hold, how much one written number
// stands for, its unit, currency and zone, and who said so. A total, a filter, a chart, `report` and a formula are
// all handed this one answer. A column may hold several kinds, and each cell is read as the kind it has, however many
// others there are. Other cells are asked only about one that can't tell by itself, such as a bare year. Where a
// single answer is needed for all, a figure or how the column is called, mainKind picks it.
import type { FieldOptions } from './aui';
import { EACH, isEmpty, isPlainObject } from './guards';
import { stringify } from './json';
import { wordsOf } from './keys';
import { columnKey, type Row } from './shape';
import {
	columnScale,
	mainKind,
	textAmounts,
	textsOf,
	type ColumnTexts
} from './shown-amounts';
import {
	columnKind,
	columnReads,
	settledOptions,
	type ColumnKind,
	type ColumnReads
} from './table';
import { columnUnit } from './values/column-unit';
import {
	isYear,
	namesMoment,
	shownDateReader,
	toDate,
	type DateReader
} from './values/dates';
import { currencyIn, namesAmount, statesScale } from './values/money';

/** Says who stated a part of a type: an option, the column's name, its cells, or the fields beside them. */
export type SaidBy = 'option' | 'name' | 'cells' | 'item';

/** Names what a formula reads a cell as; `any` for a column without any. */
export type Holds =
	| 'number'
	| 'money'
	| 'duration'
	| 'day'
	| 'moment'
	| 'text'
	| 'boolean'
	| 'list'
	| 'record'
	| 'any';

export class ColumnType {
	/** Holds the column's options, with what its values settle. */
	readonly options: FieldOptions | undefined;
	/** Says what its texts are, and counts its cells by what they are. */
	readonly texts: ColumnTexts;
	readonly rows: readonly Row[];
	readonly column: string;
	readonly #words: readonly string[];
	/** Counts the numbers, and texts of digits, that are dates: as days alone and as moments. */
	readonly #dated = { days: 0, moments: 0 };
	/** Counts the numbers among times that are none, such as a 0 for "never": they are no amounts either. */
	readonly #none: number;

	constructor(
		rows: readonly Row[],
		column: string,
		given: FieldOptions | undefined
	) {
		this.rows = rows;
		this.column = column;
		this.#words = wordsOf(column, given);
		const options = settledOptions(rows as Row[], columnKey(column), {}, given);
		this.texts = textsOf(rows, column, options);
		const { counts, numbersShow, digitsShow, classOf } = this.texts;
		const { numbers, digits, dates } = counts;
		const stated = options?.format === 'date';
		const inTexts = digits > 0 && (digitsShow === 'date' || stated || !!dates);
		const read =
			inTexts
			|| (numbers
				&& (numbersShow === 'date'
					|| stated
					|| dates
					|| namesMoment(this.#words)))
				? shownDateReader(this.#words, options)
				: undefined;
		let years = 0;
		let others = 0;
		if (read)
			for (const { cells } of rows) {
				const v = cells[column];
				const way = v === undefined ? undefined : classOf(v);
				if (way !== 'numbers' && !(inTexts && way === 'digits')) continue;
				const date = read(v);
				if (date) this.#dated[date.time ? 'moments' : 'days']++;
				else if (isYear(v)) years++;
				else if (way === 'numbers') others++;
			}
		const inNumbers = this.#dated.days + this.#dated.moments;
		this.#none = inNumbers && (stated || namesMoment(this.#words)) ? others : 0;
		// A year can't tell by itself: beside dates it is one, as a month alone is.
		const beside = dates + inNumbers;
		const rest = this.texts.filled - years - this.#none - beside;
		const asYears =
			years > 0
			&& mainKind([
				['date', beside],
				['other', rest]
			]) === 'date';
		if (asYears) this.#dated.days += years;
		this.options = asYears ? { ...options, years: true } : options;
	}

	/** Says some of its numbers are dates, or texts of digits are. */
	get datesInNumbers(): boolean {
		return this.#dated.days + this.#dated.moments > 0;
	}

	/** Counts the cells that are dates. */
	get #dates() {
		const { days, moments } = this.#dated;
		return this.texts.counts.dates + days + moments;
	}

	#kinds: [ColumnKind, number][] | undefined;
	/** Says what most of its cells are: its look goes by it. */
	get kind(): ColumnKind {
		return mainKind(this.#counted) ?? 'other';
	}

	/** Lists what a figure over it can count, the kind of most cells first: dates among notes have a latest one too. */
	get offers(): readonly ColumnKind[] {
		return this.#counted
			.filter(([kind, n]) => kind !== 'other' && n > 0)
			.sort((a, b) => b[1] - a[1])
			.map(([kind]) => kind);
	}

	/** Counts its cells by what a figure can make of them. */
	get #counted(): [ColumnKind, number][] {
		return (this.#kinds ??= this.#countKinds());
	}
	#countKinds(): [ColumnKind, number][] {
		const format = this.options?.format;
		if (format) return [[columnKind(format), this.texts.filled || 1]];
		const { counts, shows, filled, numbersShow } = this.texts;
		const { numbers, objects, digits, grouped, percent, span } = counts;
		const { days, moments } = this.#dated;
		// Numbers that show as something else, such as an ID, are no amounts.
		const amounts =
			(columnKind(numbersShow) === 'other' ? 0 : numbers - this.#none)
			+ (shows.digits ? digits : 0);
		const measures =
			Math.max(0, amounts - days - moments)
			+ objects
			+ grouped
			+ percent
			+ span;
		const others = filled - this.#none - this.#dates - measures;
		return [
			['date', this.#dates],
			['measure', measures],
			['other', others]
		];
	}

	/** Says its cells are dates, but for some: it groups by period. */
	get dated(): boolean {
		return this.kind === 'date';
	}

	/** Says its cells are amounts, but for some: they line up on the right, and take a color or a bar. */
	get numeric(): boolean {
		const { counts, filled, numbersShow } = this.texts;
		if (this.options?.format || numbersShow === undefined)
			return this.kind === 'measure';
		// Numbers that name something, such as an ID, line up as well.
		const { days, moments } = this.#dated;
		const numbers = counts.numbers - days - moments;
		return (
			this.kind === 'measure'
			|| mainKind([
				['number', numbers],
				['other', filled - numbers]
			]) === 'number'
		);
	}

	/** Says a figure counts its dates though most cells are something else. */
	get #someDates() {
		return this.offers[0] === 'date' ? 'some' : undefined;
	}

	#reads: ColumnReads | undefined;
	/** Reads its cells for the figures over it. */
	get reads(): ColumnReads {
		return (this.#reads ??= columnReads(
			this.rows,
			this.column,
			this.options,
			this.kind === 'date' ? 'most' : this.#someDates
		));
	}

	/**
	 * Says a number of it that shows as a date is a moment from epoch seconds or milliseconds (`time`, `createdAt`):
	 * one less another is a length of time. Numbers that show as dates in any other column keep their arithmetic
	 * (DateReading).
	 */
	get moments(): boolean {
		// The unit its cells read is the column's: one number tells it.
		const now = 1.7e9;
		return (
			namesMoment(this.#words)
			&& this.dates?.(now)?.ms === toDate(now)?.getTime()
		);
	}

	/** Reads the numbers and texts that show as dates; undefined where an option says it holds something else. */
	get dates(): DateReader | undefined {
		return shownDateReader(this.#words, this.options);
	}

	/** Says a number of it is an amount of money, where a currency is stated for it or beside it. */
	get money(): boolean {
		const format = this.options?.format;
		return (
			(!format || format === 'money')
			&& !this.moments
			&& namesAmount(this.#words, this.options)
		);
	}

	#holds: Holds | undefined;
	/** Names the kind a formula reads its cells as, the main one of several. */
	get holds(): Holds {
		return (this.#holds ??= this.#findHolds());
	}
	#findHolds(): Holds {
		const { counts, shows, digitsShow } = this.texts;
		const filled = this.texts.filled - this.#none;
		const { booleans, lists, records, objects, dates, days } = counts;
		const nested = booleans + lists + records + objects;
		const asDates = this.#dated;
		const others = filled - nested;
		// Under any other format, such as a chip, a number still counts as one.
		const asText = this.options?.format === 'text';
		let numbers = 0;
		let money = objects;
		if (!asText) {
			numbers =
				counts.numbers
				- this.#none
				- asDates.days
				- asDates.moments
				+ (shows.digits || digitsShow === 'date' ? counts.digits : 0)
				+ counts.grouped
				+ counts.percent;
			if (numbers && this.money)
				for (const { cells } of this.rows) {
					const v = cells[this.column];
					if (isEmpty(v) || typeof v === 'object') continue;
					if (!currencyIn(this.column, cells, this.options)) continue;
					money++;
					numbers--;
				}
		}
		const span = asText ? 0 : counts.span;
		const day = asText ? 0 : days + asDates.days;
		const moment = asText ? 0 : dates - days + asDates.moments;
		return (
			mainKind<Holds>([
				['day', day],
				['moment', moment],
				['number', numbers],
				['money', money],
				['duration', span],
				['text', others - numbers - (money - objects) - span - day - moment],
				['boolean', booleans],
				['list', lists],
				['record', records]
			]) ?? 'any'
		);
	}

	/** Gives the first row whose cell is as most are: what an icon or a note for the whole column goes by. */
	get typical(): Row | undefined {
		const { classOf, counts } = this.texts;
		// The days are among the dates.
		const common = mainKind(
			Object.entries(counts).filter(([name]) => name !== 'days')
		);
		return this.rows.find(({ cells }) => {
			const v = cells[this.column];
			return !isEmpty(v) && classOf(v) === common;
		});
	}

	/** Says how much one written number stands for, where it isn't itself; by currency where they differ. */
	get scale():
		| { times: number | Record<string, number>; said: SaidBy }
		| undefined {
		const times = columnScale(this.rows, this.column, this.options);
		if (times === undefined) return undefined;
		if (this.options?.multiplier !== undefined)
			return { times, said: 'option' };
		const named = statesScale(this.#words) || this.#words.at(-1) === 'minor';
		return { times, said: named ? 'name' : 'item' };
	}

	/** Names the unit its numbers count in, or that most of its texts state. */
	get unit(): { unit: string; said: SaidBy } | undefined {
		const stated = columnUnit(this.column, this.options);
		if (stated)
			return { unit: stated.unit, said: stated.named ? 'name' : 'option' };
		const texts = textAmounts(this.rows, this.column, this.options);
		return texts?.most && texts.unit
			? { unit: texts.unit, said: 'cells' }
			: undefined;
	}
}

/** Remembers the types of a table's columns, by its rows, which never change in place, then by column and options. */
const known = new WeakMap<readonly Row[], Map<string, ColumnType>>();

/** Gives the type of a table's column. */
export function columnType(
	rows: readonly Row[],
	column: string,
	options: FieldOptions | undefined
): ColumnType {
	let byColumn = known.get(rows);
	if (!byColumn) known.set(rows, (byColumn = new Map()));
	const key = `${column}\u0000${stringify(options ?? null)}`;
	let type = byColumn.get(key);
	if (!type) {
		type = new ColumnType(rows, column, options);
		byColumn.set(key, type);
	}
	return type;
}

/** Names the field a path ends at: `total` for `lines[].total`. */
export const fieldName = (column: string, below: readonly string[]) =>
	below.findLast((s) => s !== EACH) ?? column;

/** Lists the records inside column `column` whose fields are at `below`, as rows: a nested list is a table of its own. */
export function rowsBelow(
	rows: readonly Row[],
	column: string,
	below: readonly string[]
): Row[] {
	const out: Row[] = [];
	const name = fieldName(column, below);
	const walk = (v: unknown, parent: Record<string, unknown>, at: number) => {
		if (at === below.length)
			// An item of a list of plain values is a cell of its own.
			out.push({
				key: out.length,
				cells: parent[name] === v ? parent : { ...parent, [name]: v }
			});
		else if (Array.isArray(v))
			for (const item of v)
				walk(item, parent, below[at] === EACH ? at + 1 : at);
		else if (isPlainObject(v)) walk(v[below[at]], v, at + 1);
	};
	for (const r of rows) walk(r.cells[column], r.cells, 0);
	return out;
}
