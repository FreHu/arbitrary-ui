import { describe, expect, it } from 'vitest';
import { oneLine, shorten } from './shorten';

describe('shorten', () => {
	it('leaves a text that fits as it is', () => {
		expect(shorten('n/a', 3)).toBe('n/a');
		expect(shorten('', 3)).toBe('');
	});
	it('cuts a longer text to the length, the … included', () => {
		expect(shorten('abcdefgh', 5)).toBe('abcd…');
		expect(shorten('abcdefgh', 5)).toHaveLength(5);
	});
	it('drops the space the cut leaves before the …', () => {
		expect(shorten('abc defgh', 5)).toBe('abc…');
	});
	it('never splits an emoji written as two code units', () => {
		expect(shorten('abc😀defgh', 5)).toBe('abc…');
		expect(shorten('ab😀defgh', 5)).toBe('ab😀…');
	});
});

describe('oneLine', () => {
	it('joins lines and runs of spaces, and trims the ends', () => {
		expect(oneLine('  a\r\n\tb   c \n')).toBe('a b c');
	});
});
