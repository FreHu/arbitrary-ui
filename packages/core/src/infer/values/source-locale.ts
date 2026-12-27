// Reads numbers, dates and yes or no the way the file's locale writes them, as the `sourceLocale` and
// `sourceDecimalSeparator` options state it. Strict: what the locale writes another way isn't read. What a
// locale writes is CLDR's, as the browser's Intl formats it; its words for yes and no are listed here, as
// Intl has none. The reader's own locale is no part of it.
import { escapeRegExp } from '../guards';
import { isDateText } from './date-text';
import { asciiDigits, readsAsNumberSomehow } from './numerals';
import { isoOfParts } from './numeric-dates';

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

/** Decides whether a value names a locale the browser can format by: `de-DE`, `cs`. */
export function isLocale(v: unknown): v is string {
	if (typeof v !== 'string' || !v) return false;
	try {
		return Intl.NumberFormat.supportedLocalesOf(v).length > 0;
	} catch {
		return false;
	}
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

/** Finds the marks a locale writes in a number: before its decimals, and between its thousands (an amount of money's too). */
function marksOf(locale: string): { decimal: string; groups: string[] } {
	const partsOf = (o: Intl.NumberFormatOptions) =>
		new Intl.NumberFormat(locale, {
			...o,
			numberingSystem: 'latn'
		}).formatToParts(12345678.5);
	const plain = partsOf({});
	const money = partsOf({ style: 'currency', currency: 'EUR' });
	const of = (parts: Intl.NumberFormatPart[], type: 'decimal' | 'group') =>
		parts.find((p) => p.type === type)?.value;
	const decimal = of(plain, 'decimal') ?? '.';
	const groups = new Set(
		[of(plain, 'group'), of(money, 'group')].filter(
			(g): g is string => g !== undefined && g !== decimal
		)
	);
	return { decimal, groups: [...groups] };
}

/** Tells whether a locale groups by twos past the last three digits, as India does. */
const groupsByTwos = (locale: string) =>
	new Intl.NumberFormat(locale, { numberingSystem: 'latn' })
		.formatToParts(12345678)
		.filter((p) => p.type === 'integer')
		.some((p, i) => i === 1 && p.value.length === 2);

/** Tells whether a text needs no asciiDigits: most don't, and it costs more than the rest of the reading. */
const isAscii = (s: string) => {
	for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 127) return false;
	return true;
};

function numberReader({
	locale,
	decimal
}: SourceWriting): SourceReader['number'] {
	const own = locale === undefined ? undefined : marksOf(locale);
	let mark = own?.decimal ?? '.';
	let groups = own?.groups ?? [];
	// A column's own separator: the other mark groups, or a space or an apostrophe.
	if (decimal !== undefined && decimal !== own?.decimal) {
		mark = decimal;
		groups = [decimal === ',' ? '.' : ',', ' ', "'"];
	}
	const twos = locale !== undefined && groupsByTwos(locale);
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

/** Puts a month's name in the form it is looked up by: small letters, without a dot after it. */
const monthKey = (s: string) => s.toLowerCase().replace(/\.$/, '');

/** Gives the pattern of what a locale writes between the parts of a date: its spaces and commas may be left out. */
function literalPattern(s: string): string {
	const text = s.replace(/[\u200e\u200f\u061c]/g, '');
	if (/^\s+$/.test(text)) return `${SPACE}+`;
	const inner = text.trim();
	if (/^[.,/-]+$/.test(inner))
		return `${SPACE}*${escapeRegExp(inner)}${inner === ',' ? '?' : ''}${SPACE}*`;
	const words = inner.split(/\s+/).map(escapeRegExp).join(`${SPACE}+`);
	const side = (spaced: boolean) => (spaced ? `${SPACE}+` : '');
	return `${side(/^\s/.test(text))}${words}${side(/\s$/.test(text))}`;
}

function dateReader(locale: string): NonNullable<SourceReader['date']> {
	const format = (o: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat(locale, {
			calendar: 'gregory',
			numberingSystem: 'latn',
			timeZone: 'UTC',
			...o
		});
	const day = (month: number) => Date.UTC(2024, month, 25, 9, 5, 7);
	const months = new Map<string, number>();
	const STYLES: Intl.DateTimeFormatOptions[] = [
		{ dateStyle: 'long' },
		{ dateStyle: 'medium' },
		{ year: 'numeric', month: 'long', day: 'numeric' },
		{ year: 'numeric', month: 'short', day: 'numeric' }
	];
	for (const style of [
		...STYLES,
		{ month: 'long' } as const,
		{ month: 'short' } as const
	])
		for (let m = 0; m < 12; m++) {
			const name = format(style)
				.formatToParts(day(m))
				.find((p) => p.type === 'month')?.value;
			if (name && /\p{L}/u.test(name)) months.set(monthKey(name), m + 1);
		}
	// The clock: the locale's separator or a colon, and its words for the halves of the day where it has them.
	const clock = format({ hour: 'numeric', minute: '2-digit' });
	const halves = new Map<string, 0 | 12>();
	if (clock.resolvedOptions().hour12) {
		for (const [hour, add] of [
			[9, 0],
			[21, 12]
		] as const) {
			const name = clock
				.formatToParts(Date.UTC(2024, 0, 1, hour))
				.find((p) => p.type === 'dayPeriod')?.value;
			if (name) halves.set(name.toLowerCase(), add);
		}
		for (const [name, add] of [
			['am', 0],
			['a.m.', 0],
			['pm', 12],
			['p.m.', 12]
		] as const)
			halves.set(name, add);
	}
	const parted =
		clock
			.formatToParts(day(0))
			.find((p, i) => i > 0 && p.type === 'literal' && p.value.trim())
			?.value.trim() ?? ':';
	const colon = parted === '.' ? '[:.]' : ':';
	const half = halves.size
		? `(?:${SPACE}?(${[...halves.keys()].map(escapeRegExp).join('|')}))?`
		: '()';
	const TIME = `(?:(?:,?${SPACE}+|T)(\\d{1,2})${colon}(\\d{2})(?:${colon}(\\d{2}))?${half})?`;
	/** Holds each way to write a date: its pattern, and which group is which part. */
	const ways: { re: RegExp; order: ('year' | 'month' | 'day')[] }[] = [];
	const known = new Set<string>();
	for (const style of [
		{ year: 'numeric', month: 'numeric', day: 'numeric' } as const,
		...STYLES
	]) {
		const parts = format(style).formatToParts(day(2));
		const order: ('year' | 'month' | 'day')[] = [];
		let pattern = '';
		parts.forEach((p, i) => {
			if (p.type === 'literal') {
				const literal = literalPattern(p.value);
				// What a locale writes after its date (`2024. 03. 15.`) is left out as often.
				pattern += i === parts.length - 1 ? `(?:${literal})?` : literal;
				return;
			}
			if (p.type !== 'year' && p.type !== 'month' && p.type !== 'day') return;
			order.push(p.type);
			if (p.type === 'year') pattern += '(\\d{4})';
			else if (/\d/.test(p.value)) pattern += '(\\d{1,2})';
			else pattern += '([\\p{L}\\p{M}]+)\\.?';
		});
		if (order.length !== 3 || known.has(pattern)) continue;
		known.add(pattern);
		ways.push({ re: new RegExp(`^${pattern}${TIME}$`, 'iu'), order });
	}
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
				: months.get(monthKey(named));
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
		String((h % 12) + (halves.get(half.toLowerCase()) ?? 0)),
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
	const mark = marksOf(locale).decimal;
	return DECIMAL_MARKS.find((d) => d === mark);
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
				(locale !== undefined && WORDS[new Intl.Locale(locale).language]) || []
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
