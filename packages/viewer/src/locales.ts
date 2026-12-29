import { knownLocales } from '@arbitrary-ui/core/infer/values/source-locale';

/**
 * The UI's language is the words; numbers and dates are another choice, because a reader may want
 * English words over Chinese data. The two lists are separate for that reason.
 */

/**
 * Lists the languages the UI can be written in: the bundled catalogs, each with the region a reader picks
 * it by. A tag may carry a region its catalog does not (`en-GB` reads the English catalog).
 */
export const UI_LANGUAGES = [
	'en-US',
	'en-GB',
	'cs-CZ',
	'sk-SK',
	'uk-UA'
] as const;

/**
 * Lists the formats numbers and dates are written in, one per language and country: what the settings offer for
 * the page and the document's menu for its file. A file can be stated in each of them.
 */
export const FORMATS: readonly string[] = knownLocales().filter((tag) =>
	tag.includes('-')
);

/** Lists the formats only the settings offer: a page can be written in them, and no file is read by them. */
const PAGE_ONLY = ['ar-EG'];

/** Tells whether this browser can write numbers and dates in a format: each leaves out other languages. */
export const isWritable = (tag: string): boolean => {
	try {
		return (
			Intl.NumberFormat.supportedLocalesOf([tag]).length > 0
			&& Intl.DateTimeFormat.supportedLocalesOf([tag]).length > 0
		);
	} catch {
		return false;
	}
};

/** Lists the formats the settings offer for the page. */
export const settingsFormats = (): string[] =>
	[...FORMATS, ...PAGE_ONLY].filter(isWritable);

/** Lists the formats of the browser's languages that are among `offered`; a language alone counts as in its main country. */
export function browserFormats(
	offered: readonly string[],
	languages: readonly string[]
): string[] {
	const found = languages.flatMap((tag) => {
		try {
			const { language, region } = new Intl.Locale(tag).maximize();
			return `${language}-${region}`;
		} catch {
			return [];
		}
	});
	return [...new Set(found)].filter((tag) => offered.includes(tag));
}
