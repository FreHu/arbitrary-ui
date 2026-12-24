import { IntlMessageFormat } from 'intl-messageformat';
import { argumentsOf } from './arguments';
import en from './en.json';
import type { MessageArgs } from './message-args';
import { joinMessages, SOURCE } from './messages';
import { touchPointer, withoutKeys } from './touch-words';

/**
 * Names a message in the UI's words. Messages are ICU MessageFormat (`{n, plural, one {# item} other {# items}}`),
 * so each language says plurals and word order its own way. English is the source: every key
 * exists there. More languages come as `xx.ui.json` files a reader adds at runtime.
 */
export type MessageKey = keyof typeof en;
export type Catalog = Partial<Record<MessageKey, string>>;

export { addMessages, SOURCE } from './messages';

/**
 * Loads each other language's catalog when the UI first needs it (loadLanguage): a reader
 * downloads only theirs. A build of one file (the VS Code preview, the command line) inlines them.
 */
const loaders = catalogsByLanguage(
	import.meta.glob<Catalog>(['./*.json', '!./en.json'], { import: 'default' })
);

/** Lists the languages the UI ships in, loaded or not. */
export const LANGUAGES: readonly string[] = [SOURCE, ...Object.keys(loaders)];

/** Holds the catalogs loaded so far, the plugins' messages joined in: English from the start. */
export const BUNDLED: Record<string, Catalog> = { en };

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
 * Groups an `i18n/` folder's catalogs by language, as `import.meta.glob('./*.json', …)` gives them,
 * loaded or as loaders: `./cs.json` is `cs`.
 */
export function catalogsByLanguage<T>(
	files: Record<string, T>
): Record<string, T> {
	return Object.fromEntries(
		Object.entries(files).map(([path, catalog]) => [
			path.replace(/^.*\/|\.json$/g, ''),
			catalog
		])
	);
}

/** Gives `t` for a plugin's messages, by its own `message-args.ts` (see translateFor). */
export type TranslateFor<Args> = <K extends keyof Args & string>(
	key: K,
	...values: ValuesIn<Args, K>
) => string;

/** Holds the plugins' loaders for each language, run along with its catalog's. */
const pluginLoaders: Record<string, (() => Promise<Catalog>)[]> = {};

/** Holds each language's load, once started: it runs once, and a plugin added later chains onto it. */
const loads = new Map<string, Promise<void>>();

const listeners = new Set<() => void>();

/** Calls `listener` whenever catalogs finish loading, so a translator made before can be made again. */
export function onCatalogsLoaded(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/**
 * Lays catalogs into `locale`'s, in place: translators made before read the same object. One that
 * loaded later tells the listeners: a translator made before it fell back past this language.
 */
function joinLoaded(
	locale: string,
	catalogs: (Catalog | undefined)[],
	late = true
) {
	const found = catalogs.filter((c) => c !== undefined);
	if (found.length === 0) return;
	Object.assign((BUNDLED[locale] ??= {}), ...found);
	if (late) for (const listener of listeners) listener();
}

/** Loads one language's catalog and its plugins' messages, once. */
function loadOne(locale: string): Promise<void> {
	let load = loads.get(locale);
	if (!load) {
		const own = loaders[locale];
		const plugins = pluginLoaders[locale] ?? [];
		load =
			own || plugins.length
				? Promise.all([own?.(), ...plugins.map((l) => l())]).then(
						(c) => joinLoaded(locale, c),
						(e: unknown) => {
							// Offline before the language was ever fetched, say: the next call tries again.
							loads.delete(locale);
							throw e;
						}
					)
				: Promise.resolve();
		loads.set(locale, load);
	}
	return load;
}

/** Holds the languages whose load has ended. */
const ready = new Set<string>([SOURCE]);

/**
 * Loads the catalogs `locale` reads (`cs-CZ`: cs-CZ, cs; English is always there). A host waits for it
 * before its first render in that language; useLanguage starts it too, and the words follow once it ends.
 */
export async function loadLanguage(locale: string): Promise<void> {
	await Promise.all(
		fallbackChain(locale).map((l) => loadOne(l).then(() => ready.add(l)))
	);
}

/** Says whether `locale`'s words are there to show, so a host can render without waiting. */
export const languageReady = (locale: string) =>
	fallbackChain(locale).every((l) => ready.has(l) || !LANGUAGES.includes(l));

// Joins the plugins' messages (i18n/messages.ts), by language, to the bundled catalogs: those installed
// before this module loaded at once, each later one as it installs. English is given whole; another
// language loads with its catalog, or at once when that has already loaded.
joinMessages((messages) => {
	for (const [locale, m] of Object.entries(messages)) {
		if (typeof m !== 'function') {
			joinLoaded(locale, [m], false);
			continue;
		}
		const load = m;
		(pluginLoaders[locale] ??= []).push(load);
		const started = loads.get(locale);
		if (started)
			loads.set(
				locale,
				started
					.then(() => load())
					.then((c) => joinLoaded(locale, [c]))
					// Nothing waits on a plugin added after its language loaded: its words stay English.
					.catch((e: unknown) =>
						console.warn(`Couldn't load the ${locale} messages:`, e)
					)
			);
	}
});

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

/**
 * Gathers every message as `locale` reads it into one catalog: for a page that carries one language
 * only. Wait for loadLanguage(locale) first, or the messages come out English.
 */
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
		chain.find(
			(l) =>
				extra[l] !== undefined
				|| BUNDLED[l] !== undefined
				|| LANGUAGES.includes(l)
		) ?? SOURCE
	);
}

/**
 * Translates messages into `locale`, from its own catalogs (`extra` beside the bundled ones) or the next
 * in line. Where the pointer is a finger, the words name no keys (withoutKeys).
 */
export function translator(
	locale: string,
	extra: Record<string, Catalog> = {}
): Translate {
	const catalogs = catalogsFor(locale, extra);
	const formats = new Map<string, IntlMessageFormat | string>();
	const translate = (
		key: MessageKey,
		values?: Record<string, string | number>
	) => {
		const touch = touchPointer();
		const as = touch ? `touch:${key}` : key;
		let f = formats.get(as);
		if (f === undefined) {
			const message = messageFrom(catalogs, key);
			const text = touch ? withoutKeys(message) : message;
			try {
				f = new IntlMessageFormat(text, locale);
			} catch {
				// A broken message in a reader's catalog shows as written rather than breaking the page.
				f = text;
			}
			formats.set(as, f);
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
