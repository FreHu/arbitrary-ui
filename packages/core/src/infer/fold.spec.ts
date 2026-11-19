import { describe, expect, it } from 'vitest';
import { everyWordIn, fold } from './fold';

// Imports Unicode's own case folding, a third-party file kept as the reference (see unicode/README.md).
import CASE_FOLDING from './unicode/CaseFolding.txt?raw';

const chars = (hex: string) =>
	String.fromCodePoint(...hex.split(' ').map((h) => parseInt(h, 16)));

describe('fold', () => {
	it('folds every character as Unicode’s case folding does', () => {
		const differ: string[] = [];
		for (const line of CASE_FOLDING.split('\n')) {
			const [code, status, mapping] = line.split('; ');
			// C and F are the full folding; S is F's one-character stand-in, T Turkish only.
			if (line.startsWith('#') || !mapping || !'CF'.includes(status)) continue;
			const [from, to] = [chars(code), chars(mapping)];
			if (fold(from) !== fold(to)) differ.push(`${code} → ${mapping}`);
		}
		expect(differ).toEqual([]);
	});

	it('ignores accents, case and width the way the root collation does', () => {
		expect(fold('Žofie Dvořáková')).toBe('zofie dvorakova');
		expect(fold('Straße')).toBe('strasse');
		expect(fold('Łódź, Øresund, Đakovo')).toBe('lodz, oresund, dakovo');
		expect(fold('ＡＢＣ１２３')).toBe('abc123');
		expect(fold('カタカナ')).toBe(fold('かたかな'));
		expect(fold('ﬁle')).toBe('file');
		// Text written decomposed: the accent is a character of its own.
		expect(fold('Z\u030cofie')).toBe('zofie');
		expect(fold('soft\u00adhyphen')).toBe('softhyphen');
	});

	it('keeps what the collation tells apart', () => {
		expect(fold('ı')).not.toBe(fold('i'));
		// A Devanagari vowel sign is a letter of the word, not an accent.
		expect(fold('कि')).not.toBe(fold('क'));
		expect(fold('日本')).toBe('日本');
	});
});

describe('everyWordIn', () => {
	it('holds a text with every word, in any order, accents and case aside', () => {
		const holds = everyWordIn('  zofie NOVA ')!;
		expect(holds('Žofie Nováková')).toBe(true);
		expect(holds('Nováková, Žofie')).toBe(true);
		expect(holds('Žofie Dvořáková')).toBe(false);
	});

	it('is undefined for a query without words', () => {
		expect(everyWordIn('   ')).toBeUndefined();
	});
});
