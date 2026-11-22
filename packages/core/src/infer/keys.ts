import { own } from './record';
import type { Brand } from './guards';
import type { FormatOptions } from './values';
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
	ipv6: 'IPv6'
};

/**
 * Splits camelCase, PascalCase, snake_case, kebab-case and dotted keys into lowercase words; also
 * XML's and JSON-LD's markers (`@name`, `#text`) and namespace prefixes (`dc:creator`).
 */
export function keyWords(key: string): string[] {
	return writtenWords(key).map((w) => w.toLowerCase());
}

/** Splits a key like keyWords does, with the key's capitals kept. */
const writtenWords = (key: string) =>
	key
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
		.split(/[\s_\-.:@#]+/)
		.filter(Boolean);

/** Matches two capitals or more and nothing lower case: `CZK` in `priceCZK`, `SKU` in `SKU_code`. */
const CAPITALS = /^[A-Z\d]*[A-Z][A-Z\d]*[A-Z][A-Z\d]*$/;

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
 * title case.
 */
export function humanizeKey(key: string): string {
	// `_id`, `__proto__`, `$ref` are technical names; prettifying them hides what they are.
	if (/^[_$]/.test(key)) return key;
	const written = writtenWords(key);
	if (written.length === 0) return key;
	const shouted = !/[a-z]/.test(key);
	return written
		.map((as, i) => {
			const w = as.toLowerCase();
			const spelled = own(SPELLED, w);
			if (spelled) return spelled;
			if (!shouted && CAPITALS.test(as)) return as;
			if (ACRONYMS.has(w)) return w === 'ids' ? 'IDs' : w.toUpperCase();
			if (i > 0 && MINOR.has(w)) return w;
			return w[0].toUpperCase() + w.slice(1);
		})
		.join(' ');
}

/** Marks text shown to the reader for a column or field: a heading, never a key to look values up by. */
export type Label = Brand<string, 'Label'>;
export const asLabel = (text: string) => text as Label;

/** Gives a field's heading: its hint's label or a readable one, or with `names` the property name as is. */
export function keyLabel(
	key: string,
	o: Pick<FormatOptions, 'keys'> | undefined,
	label?: string
): Label {
	return asLabel(o?.keys === 'names' ? key : (label ?? humanizeKey(key)));
}

/** Lowers a label for mid-sentence use ("Sum of order total"): title-cased words lowered, acronyms kept. */
export function inSentence(label: string): string {
	return label.replace(/\b[A-Z][a-z]+\b/g, (w) => w.toLowerCase());
}
