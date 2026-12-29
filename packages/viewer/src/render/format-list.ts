// Lists the formats numbers and dates are written in for FormatPicker: each by its language and country, with an
// example, and found by any of its names or by how a number or a date looks.
import { displayName } from '@arbitrary-ui/core/i18n/intl';
import { uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { escapeRegExp } from '@arbitrary-ui/core/infer/guards';
import { fold, hasEveryWord, queryWords } from '@arbitrary-ui/core/infer/fold';
import {
	isLocale,
	sourceExample
} from '@arbitrary-ui/core/infer/values/source-locale';
import { isWritable } from '../locales';

/** Holds a format as a line of the picker. */
export interface FormatRow {
	tag: string;
	/** Names its language, in the UI's. */
	name: string;
	/** Names its country, where the list has the language in several. */
	country?: string;
	/** Holds 1420.50 and March 15, 2024 as it writes them. */
	number: string;
	day: string;
	/** Holds all it is found by, folded: its names in the UI's language and its own, and its tag. */
	names: string[];
}

/** Gives a tag as `Intl` spells it: `DE-de` as `de-DE`. */
function spelled(tag: string): string {
	try {
		return Intl.getCanonicalLocales(tag)[0] ?? tag;
	} catch {
		return tag;
	}
}

/** Tells whether two tags name one format, however their letters are cased. */
export const isSameFormat = (a: string | undefined, b: string | undefined) =>
	a === b || (!!a && !!b && spelled(a) === spelled(b));

/** Writes the example of a format; one the browser can't write, as a file in it does. */
function exampleOf(tag: string): Pick<FormatRow, 'number' | 'day'> {
	if (!isWritable(tag) && isLocale(tag)) return sourceExample(tag);
	try {
		return {
			number: new Intl.NumberFormat(tag, {
				minimumFractionDigits: 2,
				useGrouping: 'always',
				numberingSystem: 'latn'
			}).format(1420.5),
			day: new Intl.DateTimeFormat(tag, {
				calendar: 'gregory',
				numberingSystem: 'latn',
				timeZone: 'UTC'
			}).format(Date.UTC(2024, 2, 15))
		};
	} catch {
		return { number: '', day: '' };
	}
}

/** Splits a tag into its language and country; a tag nothing reads is its own language. */
function partsOf(tag: string): { language: string; region?: string } {
	try {
		const { language, region } = new Intl.Locale(tag);
		return { language, region };
	} catch {
		return { language: tag };
	}
}

/** Tells whether a format is of its language's main country: `de-DE`, `pt-BR`. */
function isMain(tag: string): boolean {
	const { language, region } = partsOf(tag);
	return !!region && new Intl.Locale(language).maximize().region === region;
}

/** Lists formats by their names in the UI's language, a language's main country before its others. */
export function formatRows(tags: readonly string[]): FormatRow[] {
	const ui = uiLanguage();
	const countries = Map.groupBy(tags, (tag) => partsOf(tag).language);
	return tags
		.map((tag): FormatRow => {
			const { language, region } = partsOf(tag);
			const named = (locale: string) => [
				displayName(locale, 'language', language),
				region && displayName(locale, 'region', region)
			];
			const [name = tag, country] = named(ui);
			return {
				tag,
				name,
				...(country && countries.get(language)!.length > 1 && { country }),
				...exampleOf(tag),
				// One that isn't a tag has no names of its own.
				names: [
					name,
					country,
					...(name === tag ? [] : named(language)),
					tag
				].flatMap((n) => (n ? [fold(n)] : []))
			};
		})
		.sort(
			(a, b) =>
				a.name.localeCompare(b.name, ui)
				|| Number(isMain(b.tag)) - Number(isMain(a.tag))
				|| (a.country ?? '').localeCompare(b.country ?? '', ui)
		);
}

/** Names a format in one line: German (Switzerland). */
export const formatName = ({ name, country }: FormatRow) =>
	country ? `${name} (${country})` : name;

/** Matches a query of digits and marks: a number or a date as it looks, not a name. */
const LOOKS = /^[-+]?\d[\d\s.,'’/-]*$/;

/** Writes spaces and apostrophes each as one kind, and leaves marks of direction out. */
const plain = (text: string) =>
	text
		.replace(/[\s\u00a0\u202f\u2009]+/g, ' ')
		.replaceAll('’', "'")
		.replace(/[\u200e\u200f]/g, '');

/** Matches a day written as `query` is, the year at its four digits and the day of the month where only that fits. */
function dayPattern(query: string): string {
	return escapeRegExp(query).replace(/\d+/g, (run) => {
		if (run.length === 4) return '\\d{4}';
		return Number(run) > 12 ? '15' : '\\d{1,2}';
	});
}

/**
 * Tells how well a format's example looks like `query`: 2 where the format writes a number or a day so, 1 where what
 * is typed so far may become one, 0 where it doesn't. Three digits after a single mark are thousands (`1'234`),
 * otherwise they are decimals (`1,5`).
 */
function looksLike(row: FormatRow, query: string): 0 | 1 | 2 {
	const text = plain(query.trim())
		.replace(/^[-+]/, '')
		// Groups twice where the example does once: `1.234.567,89`.
		.replace(
			/^\d{1,3}([ .,'])\d{3}(?:\1\d{3})+(?!\d)/,
			(_, mark: string) => `1${mark}234`
		);
	const look = text.replace(/\d+/g, '0');
	const number = plain(row.number).replace(/\d+/g, '0');
	if (/^\d{1,3}[ .,']\d{3}$/.test(text)) return number.startsWith(look) ? 2 : 0;
	const [day, pattern] = [plain(row.day), dayPattern(text)];
	if (
		look === number
		|| (/^0[.,']0$/.test(look) && number.endsWith(look))
		|| new RegExp(`^${pattern}[ .]*$`).test(day)
	)
		return 2;
	return number.startsWith(look) || new RegExp(`^${pattern}`).test(day) ? 1 : 0;
}

/**
 * Finds the formats `query` names, best first: a name that starts with it before one that holds it. A number or a date
 * finds the formats that write it so.
 */
export function searchFormats(
	rows: readonly FormatRow[],
	query: string
): readonly FormatRow[] {
	if (!query.trim()) return rows;
	if (LOOKS.test(query.trim())) {
		const looks = Map.groupBy(rows, (row) => looksLike(row, query));
		return looks.get(2) ?? looks.get(1) ?? [];
	}
	const words = queryWords(query);
	const found = rows.filter((row) => hasEveryWord(row.names.join(' '), words));
	const starts = (row: FormatRow) =>
		row.names.some((n) => n.startsWith(words.join(' ')));
	return [...found.filter(starts), ...found.filter((row) => !starts(row))];
}
