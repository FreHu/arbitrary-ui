// Finds the characters that make text read differently from what it holds: invisible ones, ones that
// turn its direction, spaces that aren't the ordinary one, control characters, ASCII hidden in tag
// characters, and a Cyrillic or Greek letter that looks like a Latin one inside a Latin word (or the
// other way round). Code editors and GitHub mark the same characters, for the same reason.

/** Names what a marked character does to the text, which says how to show it. */
export type HiddenKind = 'direction' | 'invisible' | 'space' | 'control';

/** Names the scripts whose letters pass for each other. */
export type LookalikeScript = 'latin' | 'cyrillic' | 'greek';

export type Marked =
	/** Holds one character that hides or changes text: its short name for a badge, its Unicode name. */
	| { kind: HiddenKind; text: string; code: string; abbr: string; name: string }
	/** Holds a run of tag characters and the ASCII text they spell, which nothing shows. */
	| { kind: 'tag'; text: string; hidden: string }
	/** Holds a letter from another script than the rest of its word, one that looks like a letter of it. */
	| {
			kind: 'lookalike';
			text: string;
			code: string;
			script: LookalikeScript;
			among: LookalikeScript;
	  };

/** Holds plain text, or a character to mark. */
export type Run = string | Marked;

/**
 * Matches the characters that may hide something. Tab, line feed and carriage return are ordinary
 * text. Fillers that draw nothing (Hangul's, the blank braille cell) pass for spaces.
 */
const HIDDEN_SOURCE =
	'[\\p{Cf}\\p{Zl}\\p{Zp}\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F-\\x9F\\u00A0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000\\u115F\\u1160\\u3164\\uFFA0\\u2800]';
const HIDDEN = new RegExp(HIDDEN_SOURCE, 'gu');
const OTHER_SCRIPT = /[\p{Script=Cyrillic}\p{Script=Greek}]/u;
/** Rules out almost every string in one test: nothing hidden, and no letter that could pass for Latin. */
const SUSPECT = new RegExp(`${HIDDEN_SOURCE}|${OTHER_SCRIPT.source}`, 'u');

/** Matches Arabic's format signs, which print (the number sign, the end of an ayah). */
const VISIBLE_FORMAT =
	/[\u0600-\u0605\u06DD\u070F\u0890\u0891\u08E2\u{110BD}\u{110CD}]/u;
const DIRECTION_MARKS = /[\u200E\u200F\u061C]/u;
const RTL_LETTERS =
	/[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}\p{Script=Adlam}]/u;
const JOINERS = /[\u200C\u200D]/u;
const SPACES = /[\p{Zs}\u115F\u1160\u3164\uFFA0\u2800]/u;
const BLACK_FLAG = 0x1f3f4;
const TAG_FIRST = 0xe0000;
const TAG_LAST = 0xe007f;

/** Names the characters a reader may meet, by the short name editors show and the Unicode name. */
const NAMES: Record<number, [string, string]> = {
	0x00: ['NUL', 'NULL'],
	0x07: ['BEL', 'BELL'],
	0x08: ['BS', 'BACKSPACE'],
	0x0b: ['VT', 'LINE TABULATION'],
	0x0c: ['FF', 'FORM FEED'],
	0x1b: ['ESC', 'ESCAPE'],
	0x7f: ['DEL', 'DELETE'],
	0x85: ['NEL', 'NEXT LINE'],
	0xa0: ['NBSP', 'NO-BREAK SPACE'],
	0xad: ['SHY', 'SOFT HYPHEN'],
	0x061c: ['ALM', 'ARABIC LETTER MARK'],
	0x115f: ['HCF', 'HANGUL CHOSEONG FILLER'],
	0x1160: ['HJF', 'HANGUL JUNGSEONG FILLER'],
	0x1680: ['OSP', 'OGHAM SPACE MARK'],
	0x180e: ['MVS', 'MONGOLIAN VOWEL SEPARATOR'],
	0x2000: ['NQSP', 'EN QUAD'],
	0x2001: ['MQSP', 'EM QUAD'],
	0x2002: ['ENSP', 'EN SPACE'],
	0x2003: ['EMSP', 'EM SPACE'],
	0x2004: ['3/MSP', 'THREE-PER-EM SPACE'],
	0x2005: ['4/MSP', 'FOUR-PER-EM SPACE'],
	0x2006: ['6/MSP', 'SIX-PER-EM SPACE'],
	0x2007: ['FSP', 'FIGURE SPACE'],
	0x2008: ['PSP', 'PUNCTUATION SPACE'],
	0x2009: ['THSP', 'THIN SPACE'],
	0x200a: ['HSP', 'HAIR SPACE'],
	0x200b: ['ZWSP', 'ZERO WIDTH SPACE'],
	0x200c: ['ZWNJ', 'ZERO WIDTH NON-JOINER'],
	0x200d: ['ZWJ', 'ZERO WIDTH JOINER'],
	0x200e: ['LRM', 'LEFT-TO-RIGHT MARK'],
	0x200f: ['RLM', 'RIGHT-TO-LEFT MARK'],
	0x2028: ['LSEP', 'LINE SEPARATOR'],
	0x2029: ['PSEP', 'PARAGRAPH SEPARATOR'],
	0x202a: ['LRE', 'LEFT-TO-RIGHT EMBEDDING'],
	0x202b: ['RLE', 'RIGHT-TO-LEFT EMBEDDING'],
	0x202c: ['PDF', 'POP DIRECTIONAL FORMATTING'],
	0x202d: ['LRO', 'LEFT-TO-RIGHT OVERRIDE'],
	0x202e: ['RLO', 'RIGHT-TO-LEFT OVERRIDE'],
	0x202f: ['NNBSP', 'NARROW NO-BREAK SPACE'],
	0x205f: ['MMSP', 'MEDIUM MATHEMATICAL SPACE'],
	0x2060: ['WJ', 'WORD JOINER'],
	0x2061: ['FA', 'FUNCTION APPLICATION'],
	0x2062: ['IT', 'INVISIBLE TIMES'],
	0x2063: ['IS', 'INVISIBLE SEPARATOR'],
	0x2064: ['IP', 'INVISIBLE PLUS'],
	0x2066: ['LRI', 'LEFT-TO-RIGHT ISOLATE'],
	0x2067: ['RLI', 'RIGHT-TO-LEFT ISOLATE'],
	0x2068: ['FSI', 'FIRST STRONG ISOLATE'],
	0x2069: ['PDI', 'POP DIRECTIONAL ISOLATE'],
	0x2800: ['BRAILLE', 'BRAILLE PATTERN BLANK'],
	0x3000: ['IDSP', 'IDEOGRAPHIC SPACE'],
	0x3164: ['HF', 'HANGUL FILLER'],
	0xfeff: ['BOM', 'ZERO WIDTH NO-BREAK SPACE'],
	0xffa0: ['HWHF', 'HALFWIDTH HANGUL FILLER']
};

const DIRECTION = new Set([
	0x061c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066,
	0x2067, 0x2068, 0x2069
]);

/** Writes a code point as Unicode does: U+202E. */
export function codePoint(c: number): string {
	return `U+${c.toString(16).toUpperCase().padStart(4, '0')}`;
}

function kindOf(ch: string, c: number): HiddenKind {
	if (DIRECTION.has(c)) return 'direction';
	if (c < 0x20 || (c >= 0x7f && c <= 0x9f)) return 'control';
	return SPACES.test(ch) ? 'space' : 'invisible';
}

/**
 * Lists Cyrillic and Greek letters that look like a Latin one, and Latin letters that look like one of
 * theirs. A word that mixes scripts is marked only through these: "ΔT" and "μm" mix scripts without
 * passing for one.
 */
const LOOKALIKES: Record<LookalikeScript, string> = {
	cyrillic: 'аеорсухіјѕԁԛԝүһӏАВЕКМНОРСТХІЈЅҮԚԜ',
	greek: 'οαιυνκρΑΒΕΖΗΙΚΜΝΟΡΤΥΧ',
	latin: 'aeopcyxijsdqwhlvABEKMHOPCTXIJSYQWZN'
};

const SCRIPTS: [LookalikeScript, RegExp][] = [
	['latin', /\p{Script=Latin}/u],
	['cyrillic', /\p{Script=Cyrillic}/u],
	['greek', /\p{Script=Greek}/u]
];

function scriptOf(letter: string): LookalikeScript | undefined {
	for (const [name, re] of SCRIPTS) if (re.test(letter)) return name;
	return undefined;
}

/** Finds, in one word, the letters of its smaller script that pass for letters of its larger one. */
function lookalikesIn(
	word: string,
	start: number,
	into: Marked[],
	at: number[]
) {
	const letters = [...word];
	const counts = new Map<LookalikeScript, number>();
	const scripts = letters.map((l) => {
		const s = scriptOf(l);
		if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
		return s;
	});
	if (counts.size < 2) return;
	// The larger script is the word's; on a tie, Latin is, as in "Ра" read as "Pa".
	const among = [...counts].sort(
		(a, b) => b[1] - a[1] || Number(b[0] === 'latin') - Number(a[0] === 'latin')
	)[0][0];
	let i = start;
	letters.forEach((l, n) => {
		const s = scripts[n];
		if (s && s !== among && LOOKALIKES[s].includes(l)) {
			into.push({
				kind: 'lookalike',
				text: l,
				code: codePoint(l.codePointAt(0)!),
				script: s,
				among
			});
			at.push(i);
		}
		i += l.length;
	});
}

/**
 * Finds where a Latin letter meets a Cyrillic or Greek one, which every word that mixes them has:
 * only the words around these are read letter by letter, so a page in one script costs one scan.
 */
const SCRIPTS_MEET =
	/\p{Script=Latin}\p{M}*[\p{Script=Cyrillic}\p{Script=Greek}]|[\p{Script=Cyrillic}\p{Script=Greek}]\p{M}*\p{Script=Latin}/gu;
const LETTER_OR_MARK = /[\p{L}\p{M}]/u;
const WORD_AT = /[\p{L}\p{M}]+/uy;
const LATIN = /\p{Script=Latin}/u;

function charBefore(text: string, at: number): number | undefined {
	if (at === 0) return undefined;
	const c = text.charCodeAt(at - 1);
	return c >= 0xdc00 && c <= 0xdfff && at >= 2 ? text.codePointAt(at - 2) : c;
}

/**
 * Tells whether a character belongs where it is:
 * - a joiner between two non-ASCII characters (an emoji family, Persian or Indic text);
 * - a direction mark in text that has right-to-left letters;
 * - Arabic's printed format signs.
 */
function belongs(
	text: string,
	ch: string,
	at: number,
	rtl: () => boolean
): boolean {
	if (VISIBLE_FORMAT.test(ch)) return true;
	if (DIRECTION_MARKS.test(ch)) return rtl();
	if (!JOINERS.test(ch)) return false;
	const prev = charBefore(text, at);
	const next = text.codePointAt(at + 1);
	return prev !== undefined && prev > 0x7f && next !== undefined && next > 0x7f;
}

const isTag = (c: number | undefined): c is number =>
	c !== undefined && c >= TAG_FIRST && c <= TAG_LAST;

/**
 * Splits text into plain runs and the characters to mark, or returns undefined when there are none:
 * the answer for almost every string, after one regular-expression test.
 */
export function markHidden(text: string): Run[] | undefined {
	if (!SUSPECT.test(text)) return undefined;
	const marks: Marked[] = [];
	const at: number[] = [];
	let done = 0;
	if (OTHER_SCRIPT.test(text) && LATIN.test(text))
		for (const b of text.matchAll(SCRIPTS_MEET)) {
			let start = b.index;
			while (start > 0 && LETTER_OR_MARK.test(text[start - 1])) start--;
			if (start < done) continue;
			WORD_AT.lastIndex = start;
			const word = WORD_AT.exec(text)![0];
			lookalikesIn(word, start, marks, at);
			done = start + word.length;
		}
	// Read once, and only when a direction mark asks.
	let rtlLetters: boolean | undefined;
	const rtl = () => (rtlLetters ??= RTL_LETTERS.test(text));
	let skip = 0;
	for (const m of text.matchAll(HIDDEN)) {
		const i = m.index;
		if (i < skip) continue;
		const ch = m[0];
		const c = ch.codePointAt(0)!;
		if (isTag(c)) {
			let end = i;
			let hidden = '';
			for (let t: number | undefined = c; isTag(t); t = text.codePointAt(end)) {
				if (t > TAG_FIRST + 0x1f && t < TAG_LAST)
					hidden += String.fromCodePoint(t - TAG_FIRST);
				end += 2;
			}
			skip = end;
			// A region's flag (🏴, tags spelling "gbsct", the cancel tag) is an emoji, not hidden text.
			if (
				charBefore(text, i) === BLACK_FLAG
				&& text.codePointAt(end - 2) === TAG_LAST
			)
				continue;
			marks.push({ kind: 'tag', text: text.slice(i, end), hidden });
			at.push(i);
			continue;
		}
		if (belongs(text, ch, i, rtl)) continue;
		const [abbr, name] = NAMES[c] ?? [codePoint(c), codePoint(c)];
		marks.push({
			kind: kindOf(ch, c),
			text: ch,
			code: codePoint(c),
			abbr,
			name
		});
		at.push(i);
	}
	if (!marks.length) return undefined;
	const order = marks.map((_, n) => n).sort((a, b) => at[a] - at[b]);
	const runs: Run[] = [];
	let plain = 0;
	for (const n of order) {
		if (at[n] > plain) runs.push(text.slice(plain, at[n]));
		runs.push(marks[n]);
		plain = at[n] + marks[n].text.length;
	}
	if (plain < text.length) runs.push(text.slice(plain));
	return runs;
}
