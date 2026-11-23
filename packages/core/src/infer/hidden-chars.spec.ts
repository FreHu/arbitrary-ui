import { describe, expect, it } from 'vitest';
import { markHidden, type Marked, type Run } from './hidden-chars';

/** Builds a string from code points, so the spec holds no character a reader can't see. */
const u = (...codes: number[]) => String.fromCodePoint(...codes);

const marked = (runs: Run[] | undefined) =>
	(runs ?? []).filter((r): r is Marked => typeof r !== 'string');

const abbrs = (text: string) =>
	marked(markHidden(text)).map((m) => ('abbr' in m ? m.abbr : m.kind));

describe('markHidden', () => {
	it('leaves ordinary text alone', () => {
		for (const text of [
			'invoice.pdf',
			'Line one\nline two\ttabbed\r\n',
			'Žluťoučký kůň',
			'Москва',
			'Αθήνα',
			'שלום',
			'東京',
			''
		])
			expect(markHidden(text), text).toBeUndefined();
	});

	it('marks a right-to-left override and keeps the text around it', () => {
		const text = `invoice_${u(0x202e)}fdp.exe`;
		const runs = markHidden(text)!;
		expect(runs).toEqual([
			'invoice_',
			{
				kind: 'direction',
				text: u(0x202e),
				code: 'U+202E',
				abbr: 'RLO',
				name: 'RIGHT-TO-LEFT OVERRIDE'
			},
			'fdp.exe'
		]);
		expect(runs.map((r) => (typeof r === 'string' ? r : r.text)).join('')).toBe(
			text
		);
	});

	it('marks zero-width, control and unusual space characters by kind', () => {
		const runs = marked(
			markHidden(`a${u(0x200b)}b${u(0x1b)}c${u(0xa0)}d${u(0xfeff)}`)
		);
		expect(runs.map((m) => [m.kind, 'abbr' in m && m.abbr])).toEqual([
			['invisible', 'ZWSP'],
			['control', 'ESC'],
			['space', 'NBSP'],
			['invisible', 'BOM']
		]);
	});

	it('names a character it has no short name for by its code point', () => {
		expect(abbrs(`x${u(0xfff9)}y`)).toEqual(['U+FFF9']);
	});

	it('marks a joiner between ASCII letters, not one inside an emoji or Persian word', () => {
		expect(abbrs(`pay${u(0x200d)}pal`)).toEqual(['ZWJ']);
		expect(abbrs(`${u(0x200c)}start`)).toEqual(['ZWNJ']);
		expect(
			markHidden(u(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467))
		).toBeUndefined();
		expect(
			markHidden(
				`${u(0x0645, 0x06cc)}${u(0x200c)}${u(0x062e, 0x0648, 0x0627, 0x0645)}`
			)
		).toBeUndefined();
	});

	it('marks direction marks only in text with no right-to-left letters', () => {
		expect(abbrs(`total${u(0x200f)}`)).toEqual(['RLM']);
		expect(
			markHidden(`${u(0x05e9, 0x05dc, 0x05d5, 0x05dd)} 42${u(0x200e)}`)
		).toBeUndefined();
	});

	it('leaves Arabic number signs, which print, alone', () => {
		expect(markHidden(`${u(0x0600)}123`)).toBeUndefined();
	});

	it('reads the text hidden in tag characters', () => {
		const smuggled = [...'hi there'].map((c) => c.codePointAt(0)! + 0xe0000);
		const runs = marked(markHidden(`ok${u(...smuggled)}`));
		expect(runs).toEqual([
			{ kind: 'tag', text: u(...smuggled), hidden: 'hi there' }
		]);
	});

	it("leaves a region's flag emoji alone", () => {
		const scotland = u(
			0x1f3f4,
			0xe0067,
			0xe0062,
			0xe0073,
			0xe0063,
			0xe0074,
			0xe007f
		);
		expect(markHidden(`Flag ${scotland}`)).toBeUndefined();
	});

	it('marks a Cyrillic letter that passes for Latin inside a Latin word', () => {
		const runs = markHidden(`p${u(0x0430)}ypal.com`)!;
		expect(runs).toEqual([
			'p',
			{
				kind: 'lookalike',
				text: u(0x0430),
				code: 'U+0430',
				script: 'cyrillic',
				among: 'latin'
			},
			'ypal.com'
		]);
	});

	it('marks a Latin letter that passes for Cyrillic inside a Cyrillic word', () => {
		const runs = marked(
			markHidden(`${u(0x041c, 0x043e, 0x0441, 0x043a, 0x0432)}a and more`)
		);
		expect(runs).toEqual([
			{
				kind: 'lookalike',
				text: 'a',
				code: 'U+0061',
				script: 'latin',
				among: 'cyrillic'
			}
		]);
	});

	it('leaves Greek symbols in Latin text that pass for nothing', () => {
		expect(markHidden(`${u(0x0394)}T = 5 ${u(0x03bc)}m`)).toBeUndefined();
	});

	it('marks a look-alike and a hidden character in the same text in order', () => {
		expect(abbrs(`${u(0x200b)}p${u(0x0430)}y`)).toEqual(['ZWSP', 'lookalike']);
	});
});
