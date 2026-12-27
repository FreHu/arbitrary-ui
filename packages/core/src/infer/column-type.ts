// Says what a column is, once, from all its rows and its options: what its cells hold, how much one written number
// stands for, its unit, currency and zone, and who said so. A total, a filter, a chart, `report` and a formula are
// all handed this one answer. A cell that contradicts it is an exception of its own row, and changes nothing for the
// others.
import type { FieldOptions } from './aui';
import { EACH, isEmpty, isPlainObject } from './guards';
import { stringify } from './json';
import { keyWords } from './keys';
import { columnKey, type Row } from './shape';
import {
	columnScale,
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
	isEpoch,
	isYear,
	namesMoment,
	shownDateReader,
	toDate,
	type DateReader
} from './values/dates';
import { currencyIn, namesAmount, statesScale } from './values/money';

/** Says who stated a part of a type: an option, the column's name, its cells, or the fields beside them. */
export type SaidBy = 'option' | 'name' | 'cells' | 'item';

/** Names what a formula reads a column's cells as; `any` where no kind has most of them. */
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

/** Finds what has the highest count, the first of equals. */
const most = <K>(counts: Iterable<[K, number]>): [K, number] | undefined =>
	[...counts].reduce<[K, number] | undefined>(
		(a, b) => (a && a[1] >= b[1] ? a : b),
		undefined
	);

export class ColumnType {
	/** Holds the column's options, with what its values settle. */
	readonly options: FieldOptions | undefined;
	/** Says what its texts are, and counts its cells by what they are. */
	readonly texts: ColumnTexts;
	readonly rows: readonly Row[];
	readonly column: string;
	readonly #words: readonly string[];
	/** Counts the numbers that are dates, as days alone and as moments. */
	readonly #dated = { days: 0, moments: 0 };

	constructor(
		rows: readonly Row[],
		column: string,
		given: FieldOptions | undefined
	) {
		this.rows = rows;
		this.column = column;
		this.#words = keyWords(column);
		const options = settledOptions(rows as Row[], columnKey(column), {}, given);
		this.texts = textsOf(rows, column, options);
		const { counts, numbersShow, digitsShow, classOf } = this.texts;
		const { numbers, digits, dates } = counts;
		const stated = options?.format === 'date';
		const inTexts = digits > 0 && (digitsShow === 'date' || stated || !!dates);
		const read =
			inTexts || (numbers && (numbersShow === 'date' || stated || dates))
				? shownDateReader(this.#words, options)
				: undefined;
		let years = 0;
		if (read)
			for (const { cells } of rows) {
				const v = cells[column];
				const way = v === undefined ? undefined : classOf(v);
				if (way !== 'numbers' && !(inTexts && way === 'digits')) continue;
				const date = read(v);
				if (date) this.#dated[date.time ? 'moments' : 'days']++;
				else if (isYear(v)) years++;
			}
		// A year in a column whose other cells are dates is one, as a month alone is. One date among counts of a
		// thousand and more makes no years of them.
		const beside = dates + this.#dated.days + this.#dated.moments;
		const asYears =
			years > 0 && beside >= years && beside * 2 > this.texts.filled - years;
		if (asYears) this.#dated.days += years;
		this.options = asYears ? { ...options, years: true } : options;
	}

	/** Counts the cells that are dates. */
	get #dates() {
		const { days, moments } = this.#dated;
		return this.texts.counts.dates + days + moments;
	}

	#kind: ColumnKind | undefined;
	/** Says what its totals can be (aggregatesFor): what most of its amounts and dates are, else what most cells are. */
	get kind(): ColumnKind {
		return (this.#kind ??= this.#findKind());
	}
	#findKind(): ColumnKind {
		const stated = columnKind(this.options?.format);
		if (stated !== 'other' || this.options?.format) return stated;
		const { counts, shows, filled, numbersShow } = this.texts;
		const { numbers, objects, digits, grouped, percent, span } = counts;
		const { days, moments } = this.#dated;
		const amounts =
			numbers - days - moments + objects + digits + grouped + percent + span;
		if (this.#dates > amounts) return 'date';
		if (textAmounts(this.rows, this.column, this.options)?.amounts)
			return 'measure';
		const measures =
			(columnKind(numbersShow) === 'measure' ? numbers : 0)
			+ objects
			+ (shows.digits ? digits : 0)
			+ grouped
			+ percent
			+ span;
		return measures * 2 >= filled && measures ? 'measure' : 'other';
	}

	/** Says most of its cells are dates, so it groups by period. One date among notes has a latest one, but no months. */
	get dated(): boolean {
		return (
			this.options?.format === 'date'
			|| (this.kind === 'date' && this.#dates * 2 > this.texts.filled)
		);
	}

	/** Says nearly all its cells are amounts, so they line up on the right and take a color or a bar. */
	get numeric(): boolean {
		if (this.options?.format) return this.kind === 'measure';
		const { counts, filled } = this.texts;
		const { numbers, objects, digits, grouped, percent, span } = counts;
		const { days, moments } = this.#dated;
		const texts = this.reads.amounts ? digits + grouped + percent + span : 0;
		return numbers - days - moments + objects + texts > filled * 0.8;
	}

	#reads: ColumnReads | undefined;
	/** Reads its cells for the figures over it. */
	get reads(): ColumnReads {
		return (this.#reads ??= columnReads(
			this.rows,
			this.column,
			this.options,
			this.kind === 'date'
		));
	}

	#moments: boolean | undefined;
	/**
	 * Says its numbers are moments from epoch seconds or milliseconds (`time`, `createdAt`): one less another is a
	 * length of time. Numbers that show as dates in any other column keep their arithmetic (DateReading).
	 */
	get moments(): boolean {
		return (this.#moments ??= this.#findMoments());
	}
	#findMoments(): boolean {
		const { numbers } = this.texts.counts;
		const read = shownDateReader(this.#words, this.options);
		if (
			!read
			|| !namesMoment(this.#words)
			|| this.#dated.moments * 2 <= numbers
		)
			return false;
		const first = this.rows.find((r) => {
			const v = r.cells[this.column];
			return typeof v === 'number' && isEpoch(v);
		})?.cells[this.column];
		// The unit its cells read is the column's: one tells it.
		return first !== undefined && read(first)?.ms === toDate(first)?.getTime();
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
			&& !statesScale(this.#words)
		);
	}

	#holds: Holds | undefined;
	/** Says what a formula reads most of its cells as. */
	get holds(): Holds {
		return (this.#holds ??= this.#findHolds());
	}
	#findHolds(): Holds {
		const { counts, shows, digitsShow, filled } = this.texts;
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
		const [kind, n] = most<Holds>([
			['number', numbers],
			['money', money],
			['duration', span],
			['day', day],
			['moment', moment],
			['text', others - numbers - (money - objects) - span - day - moment],
			['boolean', booleans],
			['list', lists],
			['record', records]
		])!;
		return n * 2 > filled ? kind : 'any';
	}

	/** Gives the first row whose cell is as most are: what an icon or a note for the whole column goes by. */
	get typical(): Row | undefined {
		const { classOf, counts } = this.texts;
		const [common] = most(Object.entries(counts)) ?? [];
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
