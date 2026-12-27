// Reads numbers, dates and yes or no the way the file's locale writes them, as the `sourceLocale` and
// `sourceDecimalSeparator` options state it. Strict: what the locale writes another way isn't read. What a
// locale writes is kept in source-locales.ts, not asked of Intl: browsers know different languages, and a file must
// read the same everywhere. The reader's own locale is no part of it.
import { escapeRegExp } from '../guards';
import { isDateText } from './date-text';
import { asciiDigits, readsAsNumberSomehow } from './numerals';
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

/** Matches a number a locale has no part in: an ID, a ZIP code. */
const CODE = /^-?0\d+$|^-?\d{16,}$/;
/** Matches a date written as digits, whatever its order, a time after it or not. */
const DIGIT_DATE = /^\d{1,2}([./-])\s?\d{1,2}\1\s?\d{4}(?:[\sT,].*)?$/;
const PERCENT = /\s?%$/;
/** Matches digits in groups of three apart by spaces, nine at least, as phone numbers are written. */
const PHONE = /^\d{3}(?:\s\d{3}){2,}$/;

/**
 * Says what a cell is: a number, a date or a percentage the file writes so (`n`, `d`, `p`), one written another way
 * (the same in capitals), or text.
 */
type CellKind = 'n' | 'd' | 'p' | 'N' | 'D' | 'P' | 't';

/** Pairs each kind with the one of cells written another way. */
const KINDS = [
	['n', 'N'],
	['d', 'D'],
	['p', 'P']
] as const satisfies readonly (readonly [CellKind, CellKind])[];

/** Holds the length of the longest text looked at: a number or a date is never as long. */
const LONGEST = 330;

/** Reads one cell: its kind, and its value as text where it fits; undefined for text. */
function readCell(
	cell: string,
	reader: SourceReader,
	numbers: boolean
): [CellKind, string?] | undefined {
	const c = cell.charCodeAt(0);
	const letter = isLetter(c);
	if (cell.length > LONGEST) return undefined;
	if (!letter && !(c >= 48 && c <= 57) && c !== 45 && c <= 127)
		return undefined;
	// A letter first: no number, and a date only where the locale puts its month's name there.
	const digits = numbers && !letter ? reader.number(cell) : undefined;
	if (digits !== undefined) return ['n', digits];
	if (isDateText(cell)) return ['d', cell];
	const date = reader.date?.(cell);
	if (date !== undefined) return ['d', date];
	if (reader.date && DIGIT_DATE.test(cell)) return ['D'];
	if (!numbers) return undefined;
	if (!cell.endsWith('%'))
		return readsAsNumberSomehow(cell) ? ['N'] : undefined;
	const bare = cell.replace(PERCENT, '');
	const share = reader.number(bare);
	if (share !== undefined) return ['p', `${share}%`];
	return readsAsNumberSomehow(bare) ? ['P'] : undefined;
}

/**
 * Reads a column's cells as its file writes them; undefined for a column of text. It is a column of numbers,
 * dates or percentages where more than half of its filled cells are, whether they fit the locale or are
 * plainly written another way; those are left as written and told (`unread`), the rest read. The words in
 * `missing` stand for no value. `numbers: false` reads dates only.
 */
export function readSourceColumn(
	cells: readonly (string | undefined)[],
	reader: SourceReader,
	missing: ReadonlySet<string>,
	{ numbers = true }: { numbers?: boolean } = {}
): SourceColumn | undefined {
	const read = new Array<unknown>(cells.length);
	const kinds = new Array<CellKind | undefined>(cells.length);
	const count: Partial<Record<CellKind, number>> = {};
	let filled = 0;
	let phones = 0;
	let changed = false;
	for (let i = 0; i < cells.length; i++) {
		const cell = cells[i];
		if (!cell || missing.has(cell)) continue;
		filled++;
		if (CODE.test(cell)) return undefined;
		const found = readCell(cell, reader, numbers);
		const kind = found === undefined ? 't' : found[0];
		if (found?.[1] !== undefined) {
			const [, value] = found;
			read[i] = kind === 'n' ? Number(value) : value;
			changed ||= value !== cell;
			if (kind === 'n' && PHONE.test(cell)) phones++;
		}
		kinds[i] = kind;
		count[kind] = (count[kind] ?? 0) + 1;
	}
	const own = KINDS.find(
		([fits, misfits]) =>
			((count[fits] ?? 0) + (count[misfits] ?? 0)) * 2 > filled
	);
	if (own === undefined) return wordColumn(cells, reader, missing);
	// Phone numbers, not amounts: every one nine digits or more, in threes.
	if (phones && phones === count.n && phones === filled) return undefined;
	const [fit, misfit] = own;
	const values = cells.map((cell, i) => {
		if (kinds[i] === undefined) return undefined;
		return kinds[i] === fit ? read[i] : cell;
	});
	const first = kinds.indexOf(misfit);
	return {
		values,
		changed,
		...(first >= 0 && {
			unread: { index: first, text: cells[first]!, count: count[misfit]! }
		})
	};
}

const isLetter = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);

/**
 * Reads a column of the locale's words for yes and no, both of them there and nothing else: a column of
 * `ja` alone may be a language's code.
 */
function wordColumn(
	cells: readonly (string | undefined)[],
	{ words }: SourceReader,
	missing: ReadonlySet<string>
): SourceColumn | undefined {
	const [first] = cells.filter((c) => c && !missing.has(c));
	if (!first || first.length > 12) return undefined;
	const small = first.toLowerCase();
	for (const pair of words) {
		if (!pair.includes(small)) continue;
		const seen = new Set<string>();
		const fits = cells.every((c) => {
			if (!c || missing.has(c)) return true;
			const word = c.toLowerCase();
			seen.add(word);
			return pair.includes(word);
		});
		if (!fits || seen.size < 2) continue;
		return {
			values: cells.map((c) =>
				!c || missing.has(c) ? undefined : c.toLowerCase() === pair[0]
			),
			changed: true
		};
	}
	return undefined;
}
