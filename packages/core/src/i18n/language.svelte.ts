import { displayName, formatCount, formatList, spokenDuration } from './intl';
import {
	catalogsByLanguage,
	SOURCE,
	translator,
	type Catalog,
	type Translate,
	type TranslateFor
} from './index';

// Holds one language for the whole UI at a time, as state: whatever reads `t` while rendering or in a
// derived re-renders when the language changes, plain .ts helpers included.
let current = $state<Translate>(translator(SOURCE));
let locale = $state(SOURCE);

/** Translates the UI's words into the current language. */
export const t: Translate = (key, ...values) => current(key, ...values);

/** Gives `t` for a plugin's own messages, typed by its `message-args.ts`: `translateFor<MessageArgs>()`. */
export const translateFor = <Args>() => t as unknown as TranslateFor<Args>;

/**
 * Gives a plugin's words: its `t`, typed by its `message-args.ts`, and its catalogs, from its JSON as
 * `import.meta.glob('./*.json', { eager: true, import: 'default' })` gives them.
 */
export const pluginWords = <Args>(
	files: Record<string, Record<string, string>>
) => ({ t: translateFor<Args>(), messages: catalogsByLanguage(files) });

let currentExtra: Record<string, Catalog> = {};

/**
 * Switches the UI to `next`, with the reader's own catalogs beside the bundled ones. The same
 * language and catalogs again change nothing: every text on the page reads `current`, so a new
 * translator re-renders all of them (a host passes its settings anew with each document).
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
}

/**
 * Joins items as the UI's language joins them, from the browser rather than the catalogs:
 * "Prague and Brno" (`conjunction`), "Prague or Brno" (`disjunction`), "a, b" (`unit`).
 */
export const listOf = (items: string[], type: Intl.ListFormatType) =>
	formatList(locale, type, items);

/** Writes a count with the UI language's grouping, for a text that has no reader settings to hand: 12,000 or 12 000. */
export const countOf = (n: number) => formatCount(n, locale);

/** Says a length of time as the UI's language says it aloud: "1 minute, 32 seconds", "2.5 seconds". */
export const spokenLength = (seconds: number, tenths: boolean) =>
	spokenDuration(locale, seconds, tenths);

/** Names a calendar unit in the UI's language: `quarter` → "quarter", "čtvrtletí". */
export const calendarUnit = (
	unit: 'day' | 'week' | 'month' | 'quarter' | 'year'
) =>
	displayName(locale, 'dateTimeField', unit === 'week' ? 'weekOfYear' : unit)
	?? unit;
