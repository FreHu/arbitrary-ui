import { describe, expect, it } from 'vitest';
import csText from '@arbitrary-ui/core/i18n/cs.json?raw';
import enText from '@arbitrary-ui/core/i18n/en.json?raw';
import skText from '@arbitrary-ui/core/i18n/sk.json?raw';
import { unicodeRanges, withoutFonts, withUsedFonts } from './fonts';

const face = (name: string, range: string) =>
	`@font-face{font-family:${name};src:url(data:font/woff2;base64,AAAA);unicode-range:${range}}`;
const LATIN = face('latin', 'U+??,U+131,U+2000-206F');
const LATIN_EXT = face('latin-ext', 'U+100-2BA,U+20A0-20AB');
const CYRILLIC = face('cyrillic', 'U+301,U+400-45F,U+2116');
const GREEK = face('greek', 'U+370-377,U+384-38A');
const css = `.a{color:red}${LATIN}${LATIN_EXT}${CYRILLIC}${GREEK}.b{}`;

describe('unicodeRanges', () => {
	it('reads single points, spans and ? wildcards', () => {
		expect(unicodeRanges('U+??,U+131,U+400-45F,U+4??')).toEqual([
			[0x0, 0xff],
			[0x131, 0x131],
			[0x400, 0x45f],
			[0x400, 0x4ff]
		]);
	});
});

describe('withoutFonts', () => {
	it('drops the fonts of the text, and keeps the one formulas take signs from', () => {
		const temml =
			'@font-face{font-family:"Temml";src:url(data:font/woff2;base64,AAAA)}';
		expect(
			withoutFonts(
				`.a{}${face("'Inter Variable'", 'U+0-FF')}${face('JetBrains Mono Variable', 'U+0-FF')}${temml}`
			)
		).toBe(`.a{}${temml}`);
	});
});

describe('withUsedFonts', () => {
	it('keeps Latin and Latin Extended, drops scripts the page has no character of', () => {
		expect(withUsedFonts(css, '{"city":"Brno"}', ['en', 'cs'])).toBe(
			`.a{color:red}${LATIN}${LATIN_EXT}.b{}`
		);
	});
	it('finds no other script in the UI’s own words, which every page carries', () => {
		for (const words of [enText, csText, skText])
			expect(withUsedFonts(css, words, ['en'])).toBe(
				`.a{color:red}${LATIN}${LATIN_EXT}.b{}`
			);
	});
	it('keeps a script the content uses', () => {
		expect(withUsedFonts(css, '{"city":"Москва"}', ['en'])).toBe(
			`.a{color:red}${LATIN}${LATIN_EXT}${CYRILLIC}.b{}`
		);
	});
	it('keeps every subset for a locale not written in Latin: its dates and words are generated', () => {
		expect(withUsedFonts(css, '{}', ['ru-RU', 'en'])).toBe(css);
		expect(withUsedFonts(css, '{}', ['el'])).toBe(css);
	});
});
