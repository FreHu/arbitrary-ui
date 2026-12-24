import { displayName, formatList, spokenDuration } from './intl';
import {
	catalogsByLanguage,
	loadLanguage,
	onCatalogsLoaded,
	SOURCE,
	translator,
	type Catalog,
	type Translate,
	type TranslateFor
} from './index';
import type { Messages } from './messages';

// Holds one language for the whole UI at a time, as state: whatever reads `t` while rendering or in a
// derived re-renders when the language changes, plain .ts helpers included.
let current = $state<Translate>(translator(SOURCE));
let locale = $state(SOURCE);

/** Translates the UI's words into the current language. */
export const t: Translate = (key, ...values) => current(key, ...values);

/** Names the UI's current language, `cs-CZ`. */
export const uiLanguage = () => locale;

/** Gives `t` for a plugin's own messages, typed by its `message-args.ts`: `translateFor<MessageArgs>()`. */
export const translateFor = <Args>() => t as unknown as TranslateFor<Args>;

/**
 * Gives a plugin's words: its `t`, typed by its `message-args.ts`, and its catalogs: English loaded,
 * the others loaded with the UI's language. From its JSON as `import en from './en.json'` and
 * `import.meta.glob(['./*.json', '!./en.json'], { import: 'default' })` give them.
 */
export const pluginWords = <Args>(
	english: Record<string, string>,
	others: Record<string, () => Promise<Record<string, string>>>
) => ({
	t: translateFor<Args>(),
	messages: catalogsByLanguage<Messages>({ en: english, ...others })
});

let currentExtra: Record<string, Catalog> = {};

// A catalog that loads after the translator was made: make it again, so the words switch language.
onCatalogsLoaded(() => {
	current = translator(locale, currentExtra);
});

/**
 * Switches the UI to `next`, with the reader's own catalogs beside the bundled ones. The same
 * language and catalogs again change nothing: every text on the page reads `current`, so a new
 * translator re-renders all of them (a host passes its settings anew with each document).
 * A language not loaded yet starts loading; the words show in English until it has (a host that
 * can wait awaits loadLanguage before its first render).
 */
export function useLanguage(next: string, extra: Record<string, Catalog> = {}) {
	const sameExtra =
		extra === currentExtra
		|| (Object.keys(extra).length === 0
			&& Object.keys(currentExtra).length === 0);
	if (next === locale && sameExtra) return;
	current = translator(next, extra);
	locale = next;
	currentExtra = extra;
	loadLanguage(next).catch((e: unknown) =>
		console.warn(`Couldn't load the ${next} messages:`, e)
	);
}

/**
 * Runs `work` with the UI's words in another language, for a text written apart from the page: `work` must
 * end at once, so that nothing on the page is drawn in between. `extra` has to hold the language's words.
 */
export function inLanguage<T>(
	next: string,
	extra: Record<string, Catalog> | undefined,
	work: () => T
): T {
	if (next === locale) return work();
	const [was, wasLocale] = [current, locale];
	current = translator(next, extra);
	locale = next;
	try {
		return work();
	} finally {
		current = was;
		locale = wasLocale;
	}
}

/**
 * Joins items as the UI's language joins them, from the browser rather than the catalogs:
 * "Prague and Brno" (`conjunction`), "Prague or Brno" (`disjunction`), "a, b" (`unit`).
 */
export const listOf = (items: string[], type: Intl.ListFormatType) =>
	formatList(locale, type, items);

/** Says a length of time aloud in the UI's language: "1 minute, 32 seconds", "2.5 seconds". */
export const spokenLength = (seconds: number, tenths: boolean) =>
	spokenDuration(locale, seconds, tenths);

/** Names a calendar unit in the UI's language: `quarter` → "quarter", "čtvrtletí". */
export const calendarUnit = (
	unit: 'day' | 'week' | 'month' | 'quarter' | 'year'
) =>
	displayName(locale, 'dateTimeField', unit === 'week' ? 'weekOfYear' : unit)
	?? unit;
