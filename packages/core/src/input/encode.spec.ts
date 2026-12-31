import { describe, expect, it } from 'vitest';
import { decodeAs, decodeBytes, ENCODINGS } from './text-in';
import { encodeAs } from './encode';
import { toHex } from '../infer/binary-testing';

const as = (encoding: string) => ({ encoding, by: 'chosen' as const });
const REPLACEMENT = String.fromCodePoint(0xfffd);
const hex = (b?: Uint8Array) => b && toHex(b);

const SAMPLES: Record<string, string> = {
	czech: 'Žluťoučký kůň úpěl ďábelské ódy.',
	russian: 'Съешь же ещё этих мягких французских булок.',
	greek: 'Ξεσκεπάζω την ψυχοφθόρα βδελυγμία.',
	japanese: 'いろはにほへと ちりぬるを、日本語のテキスト。',
	korean: '다람쥐 헌 쳇바퀴에 타고파.',
	chinese: '天地玄黄，宇宙洪荒。',
	traditional: '天地玄黃，宇宙洪荒。'
};

const IN: Record<string, string[]> = {
	czech: ['windows-1250', 'iso-8859-2'],
	russian: [
		'windows-1251',
		'koi8-r',
		'koi8-u',
		'ibm866',
		'iso-8859-5',
		'x-mac-cyrillic'
	],
	greek: ['windows-1253', 'iso-8859-7'],
	japanese: ['shift_jis', 'euc-jp', 'iso-2022-jp', 'gb18030'],
	korean: ['euc-kr', 'gb18030'],
	chinese: ['gbk', 'gb18030'],
	traditional: ['big5', 'gb18030']
};

describe('encodeAs', () => {
	it('writes the bytes other programs write', () => {
		expect(hex(encodeAs('ř', as('windows-1250')).bytes)).toBe('f8');
		expect(hex(encodeAs('日本', as('shift_jis')).bytes)).toBe('93fa967b');
		expect(hex(encodeAs('日本', as('euc-jp')).bytes)).toBe('c6fccbdc');
		expect(hex(encodeAs('a日本b', as('iso-2022-jp')).bytes)).toBe(
			'611b2442467c4b5c1b284262'
		);
		expect(hex(encodeAs('中文', as('gbk')).bytes)).toBe('d6d0cec4');
		expect(hex(encodeAs('中文', as('big5')).bytes)).toBe('a4a4a4e5');
		expect(hex(encodeAs('한국', as('euc-kr')).bytes)).toBe('c7d1b1b9');
		expect(hex(encodeAs('€', as('gb18030')).bytes)).toBe('a2e3');
		expect(hex(encodeAs('€', as('gbk')).bytes)).toBe('80');
	});

	it('reads back as the text written, in every encoding that holds it', () => {
		for (const [lang, encodings] of Object.entries(IN))
			for (const encoding of encodings) {
				const text = `${SAMPLES[lang]}\r\n{"a": 1}\n`;
				const { bytes } = encodeAs(text, as(encoding));
				expect(bytes && decodeAs(bytes, encoding), encoding).toBe(text);
			}
	});

	it('keeps every byte a single-byte encoding decodes', () => {
		const single = ENCODINGS.filter((e) => !/utf|jis|euc|gb|big5/.test(e));
		for (const encoding of single) {
			const text = decodeAs(
				Uint8Array.from({ length: 256 }, (_, i) => i),
				encoding
			).replaceAll('�', '');
			const { bytes } = encodeAs(text, as(encoding));
			expect(bytes && decodeAs(bytes, encoding), encoding).toBe(text);
		}
	});

	it('reaches beyond the BMP in GB18030 and UTF-16', () => {
		for (const encoding of ['gb18030', 'utf-16le', 'utf-16be']) {
			const { bytes } = encodeAs('a😀b', as(encoding));
			expect(bytes && decodeAs(bytes, encoding), encoding).toBe('a😀b');
		}
	});

	it('keeps the byte-order mark the file had', () => {
		for (const [encoding, mark] of [
			['utf-8', 'efbbbf'],
			['utf-16le', 'fffe'],
			['utf-16be', 'feff']
		]) {
			const bytes = encodeAs('ab', { encoding, by: 'bom' }).bytes!;
			expect(hex(bytes)?.startsWith(mark), encoding).toBe(true);
			expect(decodeBytes(bytes)).toMatchObject({ text: 'ab', encoding });
		}
		expect(hex(encodeAs('ab', as('utf-8')).bytes)).toBe('6162');
	});

	it('names the first character the encoding has no bytes for', () => {
		expect(encodeAs('ř and ž', as('windows-1252'))).toEqual({ missing: 'ř' });
		expect(encodeAs('日本 😀', as('shift_jis'))).toEqual({ missing: '😀' });
		expect(encodeAs('ｱ', as('iso-2022-jp'))).toEqual({ missing: 'ｱ' });
	});

	it('has no bytes for the mark of a byte that didn’t decode', () => {
		for (const encoding of ['windows-1253', 'shift_jis', 'gb18030'])
			expect(encodeAs(`a${REPLACEMENT}b`, as(encoding)), encoding).toEqual({
				missing: REPLACEMENT
			});
	});
});
