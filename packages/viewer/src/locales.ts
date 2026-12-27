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
 * Lists the locales numbers and dates can be written in, translated or not. Chinese is here before the UI is:
 * an English reader over Chinese data wants 1,234.5万 and 2024年3月5日, not 1.2M and Mar 5, 2024.
 * It comes in three: the mainland (zh-CN), Taiwan (zh-TW) and Hong Kong (zh-HK), which differ in
 * currency symbols, hour cycle, compact units and sort order.
 */
export const DATA_LOCALES = [
	'en-US',
	'en-GB',
	'de-DE',
	'fr-FR',
	'cs-CZ',
	'sk-SK',
	'pl-PL',
	'uk-UA',
	'ja-JP',
	'ar-EG',
	'hi-IN',
	'zh-CN',
	'zh-TW',
	'zh-HK'
] as const;

/** Lists the locales offered for how a file writes its numbers and dates. An aui file names any other. */
export const SOURCE_LOCALES = [
	'en-US',
	'en-GB',
	'de-DE',
	'de-CH',
	'fr-FR',
	'es-ES',
	'it-IT',
	'nl-NL',
	'pt-BR',
	'pl-PL',
	'cs-CZ',
	'sk-SK',
	'hu-HU',
	'uk-UA',
	'sv-SE',
	'da-DK',
	'nb-NO',
	'fi-FI',
	'tr-TR',
	'ja-JP'
] as const;
