// Reads numbers, dates and yes or no the way the file's locale writes them, as the `sourceLocale` and
// `sourceDecimalSeparator` options state it. Strict: what the locale writes another way isn't read. What a
// locale writes is kept in source-locales.ts, not asked of Intl: browsers know different languages, and a file must
// read the same everywhere. The reader's own locale is no part of it.
import { escapeRegExp } from '../guards';
import { keyWords } from '../keys';
import { isDateText } from './date-text';
import { isAddress } from './ip';
import { asciiDigits, CODE, looksLikeAmount, READ_PERCENT } from './numerals';
import { isoOfParts } from './numeric-dates';
import { SOURCE_LOCALE_FACTS, type LocaleFacts } from './source-locales';

export const DECIMAL_MARKS = [',', '.'] as const;
export type DecimalMark = (typeof DECIMAL_MARKS)[number];

/** Says how a file writes its values: its locale, a column's own decimal separator, or both. */
export interface SourceWriting {
	locale?: string;
	decimal?: DecimalMark;
}

/** Reads one cell's text; each gives undefined for text the file wouldn't write so. */
export interface SourceReader {
	/** Gives a number as its digits, with a dot before the decimals: `1.234,50` as `1234.50`. */
	number(cell: string): string | undefined;
	/** Gives a date as ISO text; unset where only the decimal separator is stated, which says nothing of dates. */
	date?(cell: string): string | undefined;
	/** Lists the locale's words for yes and no, and for true and false, in small letters. */
	words: readonly (readonly [yes: string, no: string])[];
}

/** Finds the entry of a tag in SOURCE_LOCALE_FACTS, however its letters are cased; undefined for one it lacks. */
function knownTag(tag: string): string | undefined {
	const [language, region, ...more] = tag.split('-');
	if (more.length) return undefined;
	const known = region
		? `${language.toLowerCase()}-${region.toUpperCase()}`
		: language.toLowerCase();
	return Object.hasOwn(SOURCE_LOCALE_FACTS, known) ? known : undefined;
}

/** Decides whether a value names a locale a file can be stated in: `de-DE`, `cs`. */
export const isLocale = (v: unknown): v is string =>
	typeof v === 'string' && knownTag(v) !== undefined;

/** Lists the locales a file can be stated in, languages alone among them. */
export const knownLocales = (): string[] => Object.keys(SOURCE_LOCALE_FACTS);

/** Gives what a locale writes: its language's, with what its region writes otherwise. */
function factsOf(locale: string): LocaleFacts {
	const tag = knownTag(locale) ?? 'en';
	return {
		...SOURCE_LOCALE_FACTS[tag.split('-')[0]],
		...SOURCE_LOCALE_FACTS[tag]
	} as LocaleFacts;
}

/**
 * Lists each language's words for yes and no, and those Excel writes for true and false in it. A language whose
 * words aren't certain is left out: its words stay text.
 */
const WORDS: Readonly<Record<string, readonly (readonly [string, string])[]>> =
	{
		cs: [
			['ano', 'ne'],
			['pravda', 'nepravda']
		],
		da: [
			['ja', 'nej'],
			['sand', 'falsk']
		],
		de: [
			['ja', 'nein'],
			['wahr', 'falsch']
		],
		en: [['yes', 'no']],
		es: [
			['sí', 'no'],
			['si', 'no'],
			['verdadero', 'falso']
		],
		fi: [
			['kyllä', 'ei'],
			['tosi', 'epätosi']
		],
		fr: [
			['oui', 'non'],
			['vrai', 'faux']
		],
		hu: [
			['igen', 'nem'],
			['igaz', 'hamis']
		],
		it: [
			['sì', 'no'],
			['si', 'no'],
			['vero', 'falso']
		],
		nb: [['ja', 'nei']],
		nl: [
			['ja', 'nee'],
			['waar', 'onwaar']
		],
		no: [['ja', 'nei']],
		pl: [
			['tak', 'nie'],
			['prawda', 'fałsz']
		],
		pt: [
			['sim', 'não'],
			['verdadeiro', 'falso']
		],
		sk: [
			['áno', 'nie'],
			['pravda', 'nepravda']
		],
		sv: [
			['ja', 'nej'],
			['sant', 'falskt']
		],
		tr: [
			['evet', 'hayır'],
			['doğru', 'yanlış']
		],
		uk: [['так', 'ні']]
	};

/** Matches the spaces a locale groups digits by or puts in a date, all taken as one kind. */
const SPACE = '[ \\u00a0\\u202f\\u2009]';
/** Matches the apostrophes a locale groups digits by, taken as one kind. */
const APOSTROPHE = "['’]";

/** Gives the pattern of a separator, with its kin: any space for a space, either apostrophe for one. */
function separatorPattern(s: string): string {
	if (/^\s$/.test(s)) return SPACE;
	return s === "'" || s === '’' ? APOSTROPHE : escapeRegExp(s);
}

/** Tells whether a text needs no asciiDigits: most don't, and it costs more than the rest of the reading. */
const isAscii = (s: string) => {
	for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 127) return false;
	return true;
};

function numberReader({
	locale,
	decimal
}: SourceWriting): SourceReader['number'] {
	const own = locale === undefined ? undefined : factsOf(locale);
	let [mark = '.', ...groups] = own?.marks ?? '';
	// A column's own separator: the other mark groups, or a space or an apostrophe.
	if (decimal !== undefined && decimal !== own?.marks[0]) {
		mark = decimal;
		groups = [decimal === ',' ? '.' : ',', ' ', "'"];
	}
	const twos = own?.twos;
	const grouped = groups.map(separatorPattern).map(
		(g) =>
			// One kind of separator through a number: `1.234 567` is written by nobody.
			`[1-9]\\d{0,2}(?:${g}\\d{3}){1,4}${twos ? `|[1-9]\\d?(?:${g}\\d{2}){1,4}${g}\\d{3}` : ''}`
	);
	const fits = new RegExp(
		`^-?(?:${[...grouped, '0', '[1-9]\\d{0,14}'].join('|')})(?:${escapeRegExp(mark)}\\d{1,300})?$`
	);
	const PLAIN = /^-?(?:0|[1-9]\d{0,14})$/;
	return (cell) => {
		if (PLAIN.test(cell)) return cell;
		const text = isAscii(cell) ? cell : asciiDigits(cell);
		if (!fits.test(text)) return undefined;
		const at = text.lastIndexOf(mark);
		const whole = (at < 0 ? text : text.slice(0, at)).replace(/[^\d-]/g, '');
		return at < 0 ? whole : `${whole}.${text.slice(at + mark.length)}`;
	};
}

/** Gives the pattern of what a locale writes between the parts of a date: its spaces and commas may be left out. */
function literalPattern(s: string): string {
	if (/^\s+$/.test(s)) return `${SPACE}+`;
	const inner = s.trim();
	if (/^[.,/-]+$/.test(inner))
		return `${SPACE}*${escapeRegExp(inner)}${inner === ',' ? '?' : ''}${SPACE}*`;
	const words = inner.split(/\s+/).map(escapeRegExp).join(`${SPACE}+`);
	const side = (spaced: boolean) => (spaced ? `${SPACE}+` : '');
	return `${side(/^\s/.test(s))}${words}${side(/\s$/.test(s))}`;
}

/** Matches a part of a date's shape in SOURCE_LOCALE_FACTS. */
const PART = /\{([ymdM])\}/;
const PARTS = { y: 'year', m: 'month', M: 'month', d: 'day' } as const;

function dateReader(locale: string): NonNullable<SourceReader['date']> {
	const facts = factsOf(locale);
	const months = new Map(
		(facts.months ?? '')
			.split(' ')
			.flatMap((names, m) => names.split('/').map((n) => [n, m + 1] as const))
	);
	const halves = new Map<string, 0 | 12>();
	if (facts.halves) {
		const [am, pm] = facts.halves.split('/');
		for (const name of [am, 'am', 'a.m.']) halves.set(name, 0);
		for (const name of [pm, 'pm', 'p.m.']) halves.set(name, 12);
	}
	const colon = facts.dotted ? '[:.]' : ':';
	const half = halves.size
		? `(?:${SPACE}?(${[...halves.keys()].map((h) => escapeRegExp(h).replaceAll(' ', SPACE)).join('|')}))?`
		: '()';
	const TIME = `(?:(?:,?${SPACE}+|T)(\\d{1,2})${colon}(\\d{2})(?:${colon}(\\d{2}))?${half})?`;
	/** Holds each way to write a date: its pattern, and which group is which part. */
	const ways = facts.dates.map((shape) => {
		const order: ('year' | 'month' | 'day')[] = [];
		// Split at its parts: what stands between them at the even places, a part's letter at the odd ones.
		const pieces = shape.split(PART);
		const pattern = pieces.map((piece, i) => {
			if (i % 2 === 0) {
				if (!piece) return '';
				const literal = literalPattern(piece);
				// What a locale writes after its date (`2024. 03. 15.`) is left out as often.
				return i === pieces.length - 1 ? `(?:${literal})?` : literal;
			}
			order.push(PARTS[piece as keyof typeof PARTS]);
			if (piece === 'y') return '(\\d{4})';
			return piece === 'M' ? '([\\p{L}\\p{M}]+)\\.?' : '(\\d{1,2})';
		});
		return { re: new RegExp(`^${pattern.join('')}${TIME}$`, 'iu'), order };
	});
	return (cell) => {
		if (cell.length > 60) return undefined;
		const text = isAscii(cell) ? cell : asciiDigits(cell);
		for (const { re, order } of ways) {
			const m = re.exec(text);
			if (!m) continue;
			const part = (name: 'year' | 'month' | 'day') =>
				m[order.indexOf(name) + 1];
			const named = part('month');
			const month = /^\d/.test(named)
				? Number(named)
				: months.get(named.toLowerCase());
			if (month === undefined) continue;
			const time = timeOf(m.slice(4), halves);
			if (time === null) return undefined;
			return isoOfParts(Number(part('year')), month, Number(part('day')), time);
		}
		return undefined;
	};
}

/** Reads what a date's TIME matched on the 24-hour clock: undefined for no time, null for an hour no clock has. */
function timeOf(
	[hour, minute, second, half]: (string | undefined)[],
	halves: ReadonlyMap<string, 0 | 12>
): [string, string, string | undefined] | undefined | null {
	if (hour === undefined || minute === undefined) return undefined;
	if (!half) return [hour, minute, second];
	const h = Number(hour);
	if (h < 1 || h > 12) return null;
	return [
		String(
			(h % 12) + (halves.get(half.toLowerCase().replace(/\s/g, ' ')) ?? 0)
		),
		minute,
		second
	];
}

/** Gives the character a file writes before its decimals, where that is stated and is a comma or a dot. */
export function decimalOf({
	locale,
	decimal
}: SourceWriting): DecimalMark | undefined {
	if (decimal || locale === undefined) return decimal;
	return DECIMAL_MARKS.find((d) => d === factsOf(locale).marks[0]);
}

/** Matches ISO text for a day, or a time on a clock without a zone: what a locale's date is read as. */
const LOCAL_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}(?::\d{2})?))?$/;

/** Writes a number's digits without an exponent: `0.0000001` for 1e-7. */
function plainDigits(n: number | bigint): string {
	const s = String(n);
	const small = /^(-?)(\d)(?:\.(\d+))?e-(\d+)$/.exec(s);
	if (!small) return s;
	const [, sign, first, rest = '', by] = small;
	return `${sign}0.${'0'.repeat(Number(by) - 1)}${first}${rest}`;
}

/**
 * Writes a value as text its file would write, which sourceReader reads back as the value: a number with the file's
 * decimal separator and nothing between its thousands, a day in the locale's order. `dayAs` writes a day as the file's
 * own days are written, where it can. Undefined for what has no way of its own to be written, such as a text.
 */
export function sourceText(
	v: unknown,
	writing: SourceWriting,
	dayAs: (iso: string) => string | undefined = () => undefined
): string | undefined {
	const mark = decimalOf(writing) ?? '.';
	if (typeof v === 'bigint' || (typeof v === 'number' && Number.isFinite(v)))
		return plainDigits(v).replace('.', mark);
	if (typeof v !== 'string') return undefined;
	const share = /^(-?\d+)(?:\.(\d+))?(\s?%)$/.exec(v);
	if (share)
		return `${share[1]}${share[2] ? mark + share[2] : ''}${share[3].replace(READ_PERCENT, '%')}`;
	const iso = LOCAL_ISO.exec(v);
	if (!iso || writing.locale === undefined) return undefined;
	const [, y, m, d, time] = iso;
	const [shape] = factsOf(writing.locale).dates;
	// `5. 3. 2024` is written without the zeros `05.03.2024` has.
	const pad = (s: string) => (shape.includes(' ') ? String(Number(s)) : s);
	const day =
		dayAs(v.slice(0, 10))
		?? shape.replace('{y}', y).replace('{m}', pad(m)).replace('{d}', pad(d));
	// ISO text is read in every locale, with its time as it is.
	if (day === v.slice(0, 10)) return v;
	return time ? `${day} ${time}` : day;
}

/** Says which of the day and the month a locale writes first in digits. */
export const dayOrderIn = (locale: string): 'dmy' | 'mdy' => {
	const [shape] = factsOf(locale).dates;
	return shape.indexOf('{d}') < shape.indexOf('{m}') ? 'dmy' : 'mdy';
};

const readers = new Map<string, SourceReader>();

/** Gives the reader of what a file writes so, made once for each way of writing. */
export function sourceReader(writing: SourceWriting): SourceReader {
	const key = `${writing.locale ?? ''} ${writing.decimal ?? ''}`;
	let reader = readers.get(key);
	if (!reader) {
		const { locale } = writing;
		reader = {
			number: numberReader(writing),
			...(locale !== undefined && { date: dateReader(locale) }),
			words:
				(locale !== undefined && WORDS[locale.split('-')[0].toLowerCase()])
				|| []
		};
		readers.set(key, reader);
	}
	return reader;
}

/** Says what of a column doesn't read as its file writes: the first such cell, and how many there are. */
export interface UnreadCells {
	index: number;
	text: string;
	count: number;
}

/** Holds a column read as its file writes it. */
export interface SourceColumn {
	/** Holds each cell's value: a number, ISO text for a date, `9.5%`, true or false; one that doesn't fit as written. */
	values: unknown[];
	/** Says some cell reads otherwise than it would with no locale stated: what a column of a JSON file is changed for. */
	changed: boolean;
	unread?: UnreadCells;
}

/** Matches a date written as digits, whatever its order, a time after it or not: `15.03.2024`, `2024/04/01`. */
const DIGIT_DATE =
	/^(?:\d{1,2}([./-])\s?\d{1,2}\1\s?\d{4}|\d{4}([./])\s?\d{1,2}\2\s?\d{1,2}\.?)(?:[\sT,].*)?$/;
/** Matches one with a year of two digits: `15.03.24`. */
const SHORT_YEAR = /^(\d{1,2})([./])(\d{1,2})\2\d{2}(?:\s.*)?$/;
/** Matches one with a word where a month's name would be: `1 April 2024`, `April 1, 2024`. */
const WORD_DATE =
	/^(?:\d{1,2}\.?\s+)?(\p{L}{3,})\.?\s+(?:\d{1,2},?\s+)?\d{4}$/u;
const PERCENT = /\s?%$/;
/** Matches digits in groups of three apart by spaces, nine at least, as phone numbers are written. */
const PHONE = /^\d{3}(?:\s\d{3}){2,}$/;

/** Holds the months' names in every locale offered, once one is asked for. */
let anyMonths: Set<string> | undefined;

/** Tells whether a text is plainly a date, written in whatever way. */
function looksLikeDate(text: string): boolean {
	if (DIGIT_DATE.test(text)) return true;
	const short = SHORT_YEAR.exec(text);
	if (short) {
		const [a, b] = [Number(short[1]), Number(short[3])];
		return Math.min(a, b) >= 1 && Math.min(a, b) <= 12 && Math.max(a, b) <= 31;
	}
	const word = WORD_DATE.exec(text)?.[1].toLowerCase();
	if (word === undefined) return false;
	anyMonths ??= new Set(
		Object.values(SOURCE_LOCALE_FACTS).flatMap(
			(f) => f.months?.split(/[ /]/) ?? []
		)
	);
	return anyMonths.has(word);
}

/**
 * Says what a cell is: a number, a date or a percentage the file writes so, one of those written another way
 * (`odd`), a code of digits, or text.
 */
type CellKind = 'number' | 'date' | 'percent' | 'odd' | 'code' | 'text';

/** Holds the length of the longest text looked at: a number or a date is never as long. */
const LONGEST = 330;

/** Reads one cell: its kind, and its value as text where it fits. */
function readCell(
	cell: string,
	reader: SourceReader,
	numbers: boolean
): [CellKind, string?] {
	if (cell.length > LONGEST) return ['text'];
	const c = cell.charCodeAt(0);
	// Most text starts with a letter and holds no digit: neither a number nor a date.
	if (!(c >= 48 && c <= 57) && !HAS_DIGIT.test(cell)) return ['text'];
	if (CODE.test(cell)) return ['code'];
	const digits = numbers ? reader.number(cell) : undefined;
	if (digits !== undefined) return ['number', digits];
	if (isDateText(cell)) return ['date', cell];
	const date = reader.date?.(cell);
	if (date !== undefined) return ['date', date];
	if (reader.date && looksLikeDate(cell)) return ['odd'];
	if (!numbers) return ['text'];
	const share = cell.endsWith('%')
		? reader.number(cell.replace(PERCENT, ''))
		: undefined;
	if (share !== undefined) return ['percent', `${share}%`];
	return looksLikeAmount(cell) ? ['odd'] : ['text'];
}

const HAS_DIGIT = /\p{Nd}/u;

/**
 * Gives what a text alone is read as, as a cell of a column of its kind is; undefined where it stays that text.
 * `unread` says other cells of the column aren't read (READ_PERCENT).
 */
export function readText(
	text: string,
	writing: SourceWriting,
	unread = false
): string | number | boolean | undefined {
	const reader = sourceReader(writing);
	const small = text.toLowerCase();
	const pair = reader.words.find((words) => words.includes(small));
	if (pair) return small === pair[0];
	if (isAddress(text)) return undefined;
	const [kind, value] = readCell(text, reader, true);
	if (value === undefined) return undefined;
	if (kind === 'number')
		return String(Number(value)) === text ? undefined : Number(value);
	if (kind === 'percent' && unread) return value.slice(0, -1) + READ_PERCENT;
	return value === text ? undefined : value;
}

/** Says what of a column is read, and what its name says of it. */
export interface ColumnAsked {
	/** Reads dates only. */
	numbers?: boolean;
	/** Names the column: under one that says language or country, `ja` and `no` are codes. */
	name?: string;
}

/**
 * Reads a column's cells as its file writes them; undefined for a column of text. It is a column of figures where
 * more than half of its filled cells are numbers, dates or percentages, whether they fit the locale or are plainly
 * written another way; those are left as written and told (`unread`), the rest read. So is a code such as `007`
 * among amounts; a column of them, or of codes and plain digits, is text, and so is one with an IP address in
 * it. The words in `missing` stand for no value.
 */
export function readSourceColumn(
	cells: readonly (string | undefined)[],
	reader: SourceReader,
	missing: ReadonlySet<string>,
	{ numbers = true, name = '' }: ColumnAsked = {}
): SourceColumn | undefined {
	const read = new Array<unknown>(cells.length);
	const count = { number: 0, date: 0, percent: 0, odd: 0, code: 0, text: 0 };
	const left: number[] = [];
	let filled = 0;
	let phones = 0;
	let changed = false;
	let spelled = false;
	for (let i = 0; i < cells.length; i++) {
		const cell = cells[i];
		if (!cell || missing.has(cell)) continue;
		if (isAddress(cell)) return undefined;
		filled++;
		const [kind, value] = readCell(cell, reader, numbers);
		count[kind]++;
		if (value === undefined) {
			read[i] = cell;
			if (kind !== 'text') left.push(i);
			continue;
		}
		read[i] = kind === 'number' ? Number(value) : value;
		changed ||= value !== cell;
		if (kind !== 'number') continue;
		spelled ||= !/^-?\d+$/.test(cell);
		if (PHONE.test(cell)) phones++;
	}
	if ((filled - count.text) * 2 <= filled)
		return wordColumn(cells, reader, missing, name);
	// Codes beside plain digits say the digits are codes too; phone numbers are nine digits or more, in threes.
	if (count.code && (!spelled || count.code * 2 >= filled)) return undefined;
	if (phones === filled) return undefined;
	if (count.percent && left.length)
		for (let i = 0; i < cells.length; i++) {
			const v = read[i];
			if (typeof v === 'string' && v !== cells[i] && v.endsWith('%'))
				read[i] = v.slice(0, -1) + READ_PERCENT;
		}
	return {
		values: read,
		changed,
		...(left.length && {
			unread: { index: left[0], text: cells[left[0]]!, count: left.length }
		})
	};
}

/** Lists the words of a column's name that say it holds codes of languages or countries. */
const NAMES_CODES = new Set(
	'lang language languages locale culture country nationality region sprache land jazyk langue idioma lingua'.split(
		' '
	)
);

/**
 * Reads a column of the locale's words for yes and no, and nothing else. One of them alone is enough, or a change of
 * the only `nein` would turn the column into text; not under a name that says language or country.
 */
function wordColumn(
	cells: readonly (string | undefined)[],
	{ words }: SourceReader,
	missing: ReadonlySet<string>,
	name: string
): SourceColumn | undefined {
	if (keyWords(name).some((w) => NAMES_CODES.has(w))) return undefined;
	const [first] = cells.filter((c) => c && !missing.has(c));
	if (!first || first.length > 12) return undefined;
	const small = first.toLowerCase();
	for (const pair of words) {
		if (!pair.includes(small)) continue;
		const fits = cells.every(
			(c) => !c || missing.has(c) || pair.includes(c.toLowerCase())
		);
		if (!fits) continue;
		return {
			values: cells.map((c) =>
				!c || missing.has(c) ? undefined : c.toLowerCase() === pair[0]
			),
			changed: true
		};
	}
	return undefined;
}
