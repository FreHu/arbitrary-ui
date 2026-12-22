// An exported page inlines its fonts, and each script's subset costs 3–16 KB whether or not a
// character of it ever shows. The browser only uses a subset for characters in its unicode-range,
// so one the page can't show is dropped; characters it would have drawn fall back to the next
// font in the stack, never vanish.

/** Turns `U+0-FF,U+131,U+4??` into [from, to] code point pairs. */
export function unicodeRanges(range: string): [number, number][] {
	return range.split(',').map((part) => {
		const [from, to = from] = part.trim().replace(/^U\+/i, '').split('-');
		return [
			parseInt(from.replace(/\?/g, '0'), 16),
			parseInt(to.replace(/\?/g, 'F'), 16)
		];
	});
}

const covers = (ranges: [number, number][], cp: number) =>
	ranges.some(([from, to]) => cp >= from && cp <= to);

/** Tells whether text in `locale` (its dates, numbers, words) is written in the Latin script. */
const latinScript = (locale: string) => {
	try {
		return new Intl.Locale(locale).maximize().script === 'Latn';
	} catch {
		return false;
	}
};

/**
 * Returns `css` without the @font-face subsets nothing on the page can use. Latin and Latin Extended
 * always stay: the UI is written in them, and Intl may write a currency sign the data doesn't
 * hold. Another script's subset stays when `content` has a character of it, or when a locale
 * the page formats or speaks in isn't written in Latin, as Russian dates are not.
 */
export function withUsedFonts(
	css: string,
	content: string,
	locales: string[]
): string {
	if (!locales.every(latinScript)) return css;
	const used = new Set<number>();
	// Latin always stays, so only what lies past its 256 characters is looked for.
	for (const [ch] of content.matchAll(/[^\0-\u00ff]/gu))
		used.add(ch.codePointAt(0)!);
	return css.replace(/@font-face\{[^}]*\}/g, (face) => {
		const range = /unicode-range:([^;}]+)/.exec(face)?.[1];
		if (!range) return face;
		const ranges = unicodeRanges(range);
		if (covers(ranges, 0x41) || covers(ranges, 0x100)) return face;
		for (const cp of used) if (covers(ranges, cp)) return face;
		return '';
	});
}

/** Splits `css` into its @font-face rules and the rest. */
export function fontFaces(css: string): { faces: string[]; rules: string } {
	const faces: string[] = [];
	const rules = css.replace(/@font-face\{[^}]*\}/g, (face) => {
		faces.push(face);
		return '';
	});
	return { faces, rules };
}

/** Names the families text is drawn in unless the page uses the reader's own (tokens.css). */
const TEXT_FONTS = ['Inter Variable', 'JetBrains Mono Variable'];

/**
 * Returns `css` without the fonts text is drawn in, for a page in the reader's own. A font that is there for
 * its signs stays: formulas take script letters and primes from Temml's, which no device has.
 */
export const withoutFonts = (css: string) =>
	css.replace(/@font-face\{[^}]*\}/g, (face) => {
		const family = /font-family:\s*["']?([^;"'}]+)/.exec(face)?.[1].trim();
		return family && TEXT_FONTS.includes(family) ? '' : face;
	});
