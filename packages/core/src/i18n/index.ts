import { IntlMessageFormat } from 'intl-messageformat';
import { argumentsOf } from './arguments';
import cs from './cs.json';
import en from './en.json';
import sk from './sk.json';
import uk from './uk.json';
import type { MessageArgs } from './message-args';

/**
 * Names a message in the UI's words. Messages are ICU MessageFormat (`{n, plural, one {# item} other {# items}}`),
 * so each language says plurals and word order its own way. English is the source: every key
 * exists there. More languages come as `xx.ui.json` files a reader adds at runtime.
 */
export type MessageKey = keyof typeof en;
export type Catalog = Partial<Record<MessageKey, string>>;

export const SOURCE = 'en';
export const BUNDLED: Record<string, Catalog> = {
	en,
	cs,
	sk,
	uk
};

/** Gives what a message of a catalog takes, by its `message-args.ts`: nothing, or each of its arguments. */
export type ValuesIn<Args, K extends keyof Args> = [Args[K]] extends [never]
	? []
	: [values: Args[K]];

/** Gives what a message takes (`message-args.ts`, from en.yaml). */
export type ValuesOf<K extends MessageKey> = ValuesIn<MessageArgs, K>;

/** Picks a catalog's messages that take no arguments, for keys chosen at run time. */
export type PlainKeyOf<Args> = {
	[K in keyof Args]: [Args[K]] extends [never] ? K : never;
}[keyof Args];

/** Names a message that takes no arguments, for keys chosen at run time (a tab's label). */
export type PlainKey = PlainKeyOf<MessageArgs>;

export type Translate = <K extends MessageKey>(
	key: K,
	...values: ValuesOf<K>
) => string;

/**
 * Groups a plugin's catalogs by language, from its `i18n/` folder's JSON as
 * `import.meta.glob('./*.json', { eager: true, import: 'default' })` gives them: `./cs.json` is `cs`.
 */
export const catalogsByLanguage = (
	files: Record<string, Record<string, string>>
): Record<string, Record<string, string>> =>
	Object.fromEntries(
		Object.entries(files).map(([path, catalog]) => [
			path.replace(/^.*\/|\.json$/g, ''),
			catalog
		])
	);

/** Gives `t` for a plugin's messages, by its own `message-args.ts` (see translateFor). */
export type TranslateFor<Args> = <K extends keyof Args & string>(
	key: K,
	...values: ValuesIn<Args, K>
) => string;

/**
 * Joins a plugin's messages, by language, to the bundled catalogs. Each key starts with the
 * plugin's name and a dot (`music.play`), so no plugin takes another's words or the app's.
 */
export function addMessages(
	plugin: string,
	messages: Record<string, Record<string, string>>
) {
	for (const [locale, catalog] of Object.entries(messages)) {
		const wrong = Object.keys(catalog).find((k) => !k.startsWith(`${plugin}.`));
		if (wrong)
			throw new Error(
				`${plugin}: message ${wrong} doesn't start with "${plugin}."`
			);
		// In place: translators made before this read the same catalogs.
		Object.assign((BUNDLED[locale] ??= {}), catalog);
	}
}

/**
 * Returns a reader's catalog without the messages whose placeholders English doesn't have (`{totl}`
 * for `{total}`): those show from the next language in line, as a message that doesn't parse does.
 */
export function withSourceArguments(catalog: Catalog): Catalog {
	const source = BUNDLED[SOURCE];
	return Object.fromEntries(
		Object.entries(catalog).filter(([key, message]) => {
			const english = source[key as MessageKey];
			if (english === undefined || message === undefined) return false;
			try {
				const allowed = new Set(argumentsOf(english));
				return argumentsOf(message).every((a) => allowed.has(a));
			} catch {
				// Doesn't parse: translator shows it as written.
				return true;
			}
		})
	);
}

/** Reads a reader's catalog file: its text messages, leaving out whatever else it holds. */
export function readCatalog(text: string): Catalog {
	try {
		const raw: unknown = JSON.parse(text);
		if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
			return {};
		return Object.fromEntries(
			Object.entries(raw).filter(([, v]) => typeof v === 'string')
		);
	} catch {
		return {};
	}
}

/** Turns `cs-CZ` into cs-CZ, cs, then English: the most specific catalog that has the key wins. */
export function fallbackChain(locale: string): string[] {
	const chain: string[] = [];
	const parts = locale.split('-');
	for (let n = parts.length; n > 0; n--)
		chain.push(parts.slice(0, n).join('-'));
	if (!chain.includes(SOURCE)) chain.push(SOURCE);
	return chain;
}

/** Lists the catalogs `locale` reads from, first the most specific: a reader's own before the bundled. */
const catalogsFor = (locale: string, extra: Record<string, Catalog>) =>
	fallbackChain(locale)
		.flatMap((l) => [extra[l], BUNDLED[l]])
		.filter((c): c is Catalog => !!c);

/** Returns the message from the first catalog in the chain that has it, or the key itself when none does. */
const messageFrom = (catalogs: Catalog[], key: MessageKey): string =>
	catalogs.find((c) => c[key] !== undefined)?.[key] ?? key;

/** Gathers every message as `locale` reads it into one catalog: for a page that carries one language only. */
export function resolvedCatalog(
	locale: string,
	extra: Record<string, Catalog> = {}
): Catalog {
	const catalogs = catalogsFor(locale, extra);
	return Object.fromEntries(
		(Object.keys(BUNDLED[SOURCE]) as MessageKey[]).map((key) => [
			key,
			messageFrom(catalogs, key)
		])
	);
}

/**
 * Finds the language whose catalog the UI actually reads: the first in `locale`'s fallback chain that
 * has one, English when none does. A host writes it to the page's `lang`, so the words on the page
 * are declared as the language they are in, not as the tag that was asked for.
 */
export function resolvedLanguage(
	locale: string,
	extra: Record<string, Catalog> = {}
): string {
	const chain = fallbackChain(locale);
	return (
		chain.find((l) => extra[l] !== undefined || BUNDLED[l] !== undefined)
		?? SOURCE
	);
}

/** Translates messages into `locale`, from its own catalogs (`extra` beside the bundled ones) or the next in line. */
export function translator(
	locale: string,
	extra: Record<string, Catalog> = {}
): Translate {
	const catalogs = catalogsFor(locale, extra);
	const formats = new Map<MessageKey, IntlMessageFormat | string>();
	const translate = (
		key: MessageKey,
		values?: Record<string, string | number>
	) => {
		let f = formats.get(key);
		if (f === undefined) {
			const text = messageFrom(catalogs, key);
			try {
				f = new IntlMessageFormat(text, locale);
			} catch {
				// A broken message in a reader's catalog shows as written rather than breaking the page.
				f = text;
			}
			formats.set(key, f);
		}
		if (typeof f === 'string') return f;
		try {
			return String(f.format(values));
		} catch {
			// An argument missing: the message as written, rather than taking down what shows it.
			return messageFrom(catalogs, key);
		}
	};
	return translate;
}
