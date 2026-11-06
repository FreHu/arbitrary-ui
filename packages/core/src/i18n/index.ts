import { IntlMessageFormat } from 'intl-messageformat';
import cs from './cs.json';
import en from './en.json';
import sk from './sk.json';
import uk from './uk.json';

/**
 * The UI's words. Messages are ICU MessageFormat (`{n, plural, one {# item} other {# items}}`),
 * so each language says plurals and word order its own way. English is the source: every key
 * exists there. More languages come as `xx.ui.json` files a reader adds at runtime.
 */
export type MessageKey = keyof typeof en;
export type Catalog = Partial<Record<MessageKey, string>>;

export const SOURCE = 'en';
export const BUNDLED: Record<string, Catalog> = { en, cs, sk, uk };

export type Translate = (
	key: MessageKey,
	values?: Record<string, string | number>
) => string;

/** A reader's catalog file: its text messages, whatever else it holds left out. */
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

/** `cs-CZ` → cs-CZ, cs, then English: the most specific catalog that has the key wins. */
export function fallbackChain(locale: string): string[] {
	const chain: string[] = [];
	const parts = locale.split('-');
	for (let n = parts.length; n > 0; n--)
		chain.push(parts.slice(0, n).join('-'));
	if (!chain.includes(SOURCE)) chain.push(SOURCE);
	return chain;
}

/** The catalogs `locale` reads from, first the most specific: a reader's own before the bundled. */
const catalogsFor = (locale: string, extra: Record<string, Catalog>) =>
	fallbackChain(locale)
		.flatMap((l) => [extra[l], BUNDLED[l]])
		.filter((c): c is Catalog => !!c);

/** Every message as `locale` reads it, in one catalog: for a page that carries one language only. */
export function resolvedCatalog(
	locale: string,
	extra: Record<string, Catalog> = {}
): Catalog {
	const catalogs = catalogsFor(locale, extra);
	return Object.fromEntries(
		(Object.keys(BUNDLED[SOURCE]) as MessageKey[]).map((key) => [
			key,
			catalogs.find((c) => c[key] !== undefined)?.[key] ?? key
		])
	);
}

/** Messages in `locale`, from its own catalogs (`extra` beside the bundled ones) or the next in line. */
export function translator(
	locale: string,
	extra: Record<string, Catalog> = {}
): Translate {
	const catalogs = catalogsFor(locale, extra);
	const formats = new Map<MessageKey, IntlMessageFormat | string>();
	return (key, values) => {
		let f = formats.get(key);
		if (f === undefined) {
			const text = catalogs.find((c) => c[key] !== undefined)?.[key] ?? key;
			try {
				f = new IntlMessageFormat(text, locale);
			} catch {
				// A broken message in a reader's catalog shows as written rather than breaking the page.
				f = text;
			}
			formats.set(key, f);
		}
		return typeof f === 'string' ? f : String(f.format(values));
	};
}
