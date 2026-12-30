import { measureWords } from './values/measures';
import { own } from './record';
import type { Brand } from './guards';
import type { FormatOptions } from './values';
import { headingUnit } from './values/heading-unit';
const ACRONYMS = new Set([
	'id',
	'ids',
	'url',
	'uri',
	'api',
	'ip',
	'uuid',
	'guid',
	'sku',
	'vat',
	'iban',
	'ean',
	'isbn',
	'gtin',
	'mpn',
	'html',
	'json',
	'csv',
	'css',
	'sql',
	'http',
	'https',
	'utc',
	'ui',
	'xml',
	'rss',
	'pom'
]);

/** Holds words with a spelling of their own, neither title nor upper case. */
const SPELLED: Record<string, string> = {
	graphql: 'GraphQL',
	junit: 'JUnit',
	oauth: 'OAuth',
	jwt: 'JWT',
	ios: 'iOS',
	macos: 'macOS',
	ipv4: 'IPv4',
	ipv6: 'IPv6',
	gtin8: 'GTIN-8',
	gtin12: 'GTIN-12',
	gtin13: 'GTIN-13',
	gtin14: 'GTIN-14',
	github: 'GitHub',
	vscode: 'VS Code',
	shopify: 'Shopify',
	deepseek: 'DeepSeek',
	harness: 'Harness'
};

/**
 * Matches an XML or JSON-LD namespace prefix before a name: `d:` in OData's `d:CustomerID`, `dc:`
 * in `dc:creator`, `m:` in the attribute `@m:type`, `schema:` in `schema:name`. Not `xmlns:` declaring
 * a prefix (`@xmlns:atom`).
 */
const NAMESPACE_PREFIX =
	/^(@?)(?!xmlns:)[A-Za-z][A-Za-z0-9]{0,9}:(?=[A-Za-z_])/;

/**
 * Tells whether an object would list these names out of the order given: JavaScript puts a key
 * written as a whole number (`2025`, not `07` or `-1`) before every other, in ascending order. So a
 * header `Region, 2025, 2026` makes records whose fields read `2025, 2026, Region`, and a reader that
 * knows its header's order states it as the table's `columns`.
 */
export function reordersAsKeys(names: readonly string[]): boolean {
	const listed = Object.keys(Object.fromEntries(names.map((n) => [n, 0])));
	return listed.some((n, i) => n !== names[i]);
}

/** Returns a key without its namespace prefix: `d:CustomerID` → `CustomerID`, `@m:type` → `@type`. */
export const withoutPrefix = (key: string) =>
	key.replace(NAMESPACE_PREFIX, '$1');

/**
 * Lists the keys whose names repeat once their prefixes are left out, as RSS's `link` beside
 * `atom:link`: their labels keep the prefix, so the two tell apart.
 */
export function prefixNeeded(keys: Iterable<string>): Set<string> {
	const byName = new Map<string, string[]>();
	for (const k of keys) {
		const name = withoutPrefix(k);
		byName.set(name, [...(byName.get(name) ?? []), k]);
	}
	return new Set([...byName.values()].filter((ks) => ks.length > 1).flat());
}

/**
 * Splits camelCase, PascalCase, snake_case, kebab-case and dotted keys into lowercase words; also
 * XML's and JSON-LD's markers (`@name`, `#text`). A namespace prefix (`dc:creator`) isn't a word. A unit in brackets
 * is the last word, as in a name that ends in it: `Wait (ms)` gives those of `wait_ms`.
 */
export function keyWords(key: string): readonly string[] {
	let words = keyWordsCache.get(key);
	if (!words) {
		const unit = headingUnit(key);
		words = writtenWords(unit?.name ?? key).map((w) => w.toLowerCase());
		if (unit) words = [...words, unit.word];
		if (keyWordsCache.size >= KEY_WORDS_KEPT) keyWordsCache.clear();
		keyWordsCache.set(key, words);
	}
	return words;
}

/**
 * Gives the words that say what column `key` holds: those of the column it reads as, where a formula says one, or of the
 * unit of measure its options state.
 */
export const wordsOf = (
	key: string,
	options: { as?: string; sourceUnit?: string } | undefined
) => measureWords(options?.sourceUnit) ?? keyWords(options?.as ?? key);

/**
 * Remembers keyWords' answers: formatting a value asks for its key's words, so a table asks once per
 * cell for the same few keys, which took a tenth of searching a million rows. Shared, so read-only.
 */
const keyWordsCache = new Map<string, readonly string[]>();
/** Holds at most this many keys, then starts over: a document can have as many keys as values. */
const KEY_WORDS_KEPT = 4096;

/**
 * Matches digits joined by dots that make a number (`1.2.3` in `v1.2.3`, `4.1` in `gpt 4.1`): they start
 * the key or follow anything but a dot. After a dot they are a path's list positions (`rows.0.1`).
 */
const DOTTED_NUMBER = /(^|[^.\d])(\d+(?:\.\d+)+)/g;
/** Stands in for a number's dot while the key splits at the others. */
const KEPT_DOT = '\u0000';

/** Splits a key like keyWords does, with the key's capitals kept; its namespace prefix too with `keepPrefix`. */
const writtenWords = (key: string, keepPrefix = false) =>
	(keepPrefix ? key : withoutPrefix(key))
		.replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2')
		// `HTTPStatus` splits before `St`; a plural acronym (`SKUs`, `URLs`) doesn't split before its `s`.
		.replace(/(\p{Lu}+)(\p{Lu}(?:s\p{Ll}|(?!s)\p{Ll}))/gu, '$1 $2')
		.replace(
			DOTTED_NUMBER,
			(_, before: string, n: string) => before + n.replaceAll('.', KEPT_DOT)
		)
		.split(/[\s_\-.:@#]+/)
		.filter(Boolean)
		.map((w) => w.replaceAll(KEPT_DOT, '.'));

/** Matches two capitals or more and no lower case but a plural `s`: `CZK` in `priceCZK`, `SKU` in `SKU_code`, `URLs`. */
const CAPITALS = /^[\p{Lu}\d]*\p{Lu}[\p{Lu}\d]*\p{Lu}[\p{Lu}\d]*s?$/u;

/** Lists joiners that stay lowercase mid-label. `at` and `by` aren't: in keys they name the field. */
const MINOR = new Set([
	'a',
	'an',
	'the',
	'and',
	'or',
	'of',
	'to',
	'in',
	'on',
	'for',
	'per',
	'vs',
	'via'
]);

/**
 * Turns a key into title case, as keys read as names: `createdAt` → "Created At", `pricePerUnit` → "Price per Unit".
 * A word in capitals keeps them where the key has lower case too (`priceCZK` → "Price CZK"); a key
 * all in capitals (`MAX_RETRIES`, a database export's `NAME`) is shouted, not spelled, and reads in
 * title case. A namespace prefix is left out (`d:CustomerID` → "Customer ID") unless `keepPrefix`
 * (prefixNeeded).
 */
export function humanizeKey(key: string, keepPrefix = false): string {
	// `_id`, `__proto__`, `$ref` are technical names; prettifying them hides what they are.
	if (/^[_$]/.test(key)) return key;
	const written = writtenWords(key, keepPrefix);
	if (written.length === 0) return key;
	const shouted = !/\p{Ll}/u.test(key);
	return written
		.map((as, i) => {
			const w = as.toLowerCase();
			const spelled = own(SPELLED, w);
			if (spelled) return spelled;
			if (!shouted && CAPITALS.test(as)) return as;
			if (ACRONYMS.has(w)) return w === 'ids' ? 'IDs' : w.toUpperCase();
			if (i > 0 && MINOR.has(w)) return w;
			// Georgian writes no word with one capital at its start.
			if (/^\p{Script=Georgian}/u.test(w)) return w;
			return w[0].toUpperCase() + w.slice(1);
		})
		.join(' ');
}

/** Marks text shown to the reader for a column or field: a heading, never a key to look values up by. */
export type Label = Brand<string, 'Label'>;
export const asLabel = (text: string) => text as Label;

/**
 * Gives a field's heading: its option's label or a readable one, or with `names` the property name as
 * is. `keepPrefix` keeps a namespace prefix a sibling needs (prefixNeeded).
 */
export function keyLabel(
	key: string,
	o: Pick<FormatOptions, 'keys'> | undefined,
	label?: string,
	keepPrefix = false
): Label {
	return asLabel(
		o?.keys === 'names' ? key : (label ?? humanizeKey(key, keepPrefix))
	);
}

/** Lowers a label for mid-sentence use ("Sum of order total"): title-cased words lowered, acronyms kept. */
export function inSentence(label: string): string {
	return label.replace(
		/(?<![\p{L}\p{N}_])\p{Lu}[\p{Ll}\p{M}]+(?![\p{L}\p{N}_])/gu,
		(w) => (SPELLED[w.toLowerCase()] === w ? w : w.toLowerCase())
	);
}

/** Lists the last words of a header whose digits name something rather than count it. */
const WRITTEN_AS_IS = new Set([
	'version',
	'ver',
	'revision',
	'rev',
	'release',
	'code'
]);

/**
 * Decides whether a header is like `version`, `api_ver`, `Rev.`, `Customs code`, `zipCode`: its `1.10` is not `1.1`
 * and its `7412.20` not `7412.2`, so no number is read in it.
 */
export function namesWrittenAsIs(header: string): boolean {
	return WRITTEN_AS_IS.has(keyWords(header).at(-1) ?? '');
}

/** Tells whether a header written as is may name a day instead (`Release`): dates are read in it, numbers aren't. */
export const mayNameDay = (header: string): boolean =>
	keyWords(header).at(-1) === 'release';
