/**
 * Folds text as search compares it: "zofie" finds "Žofie", "strasse" "Straße", "ＡＢＣ" "abc", "かな"
 * "カナ". Case follows Unicode's full case folding; which letters are otherwise the same is the
 * Unicode root collation's call (CLDR's default sort order, the browser's `Intl.Collator`): two
 * letters fold together only where it says they differ by no more than accent, case or width. So
 * `ı` stays apart from `i`, and a Devanagari vowel sign is never dropped as if it were an accent.
 */
const same = new Intl.Collator('und', { sensitivity: 'base' }).compare;

const BEYOND_ASCII = /[^\0-\x7f]/gu;
const MARKS = /\p{M}/gu;
const LETTER = /^\p{L}$/u;
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];

/**
 * Removes the case of a character: it is lowered, raised and lowered again, which is how JavaScript reaches
 * full case folding (ẞ to ß to "SS" to "ss"). A letter that turns into one other letter only
 * where the collation agrees: Turkish ı would otherwise become i.
 */
function caseless(c: string): string {
	const f = c.toLowerCase().toUpperCase().toLowerCase();
	return [...f].length === 1 && LETTER.test(c) && same(c, f) !== 0
		? c.toLowerCase()
		: f;
}

/** Returns a letter without accent or width: the first of these the collation calls the same letter. */
function base(c: string): string {
	const cp = c.codePointAt(0)!;
	const stripped = c.normalize('NFKD').replace(MARKS, '').toLowerCase();
	const candidates = [
		...(stripped === c ? [] : [stripped]),
		// Katakana as hiragana.
		...(cp >= 0x30a1 && cp <= 0x30f6 ? [String.fromCodePoint(cp - 0x60)] : []),
		// Nothing, where the collation ignores the character: a lone accent, a soft hyphen.
		'',
		...LETTERS
	];
	return candidates.find((x) => same(c, x) === 0) ?? c;
}

const folded = new Map<string, string>();

function foldChar(c: string): string {
	let f = folded.get(c);
	if (f === undefined) {
		f = [...caseless(c)].map(base).join('');
		folded.set(c, f);
	}
	return f;
}

export function fold(text: string): string {
	// Folded characters come out lowercase already, so lowering the whole is the ASCII's turn.
	return text.replace(BEYOND_ASCII, foldChar).toLowerCase();
}

/** Splits a query into its space-separated words, folded. */
export const queryWords = (query: string) =>
	fold(query).split(/\s+/).filter(Boolean);

/** Decides whether folded text holds every one of the words (queryWords). */
export const hasEveryWord = (folded: string, words: readonly string[]) =>
	words.every((w) => folded.includes(w));

/**
 * Decides whether a text holds every word of `query`, accents, case and width aside: "zofie" finds
 * "Žofie". Undefined for a query without words, which leaves everything in.
 */
export function everyWordIn(
	query: string
): ((text: string) => boolean) | undefined {
	const words = queryWords(query);
	return words.length ? (text) => hasEveryWord(fold(text), words) : undefined;
}
