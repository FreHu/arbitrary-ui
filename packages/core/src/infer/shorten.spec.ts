import { describe, expect, it } from 'vitest';
import { charsAfter, cutText, oneLine, shorten } from './shorten';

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

describe('cutText and charsAfter', () => {
	it('cuts at the length, or one short where an emoji would split', () => {
		expect(cutText('abcdef', 3)).toBe('abc');
		expect(cutText('ab😀def', 3)).toBe('ab');
		expect(cutText('ab😀def', 4)).toBe('ab😀');
		expect(cutText('ab', 3)).toBe('ab');
	});
	it('counts what is left as characters, an emoji as one', () => {
		expect(charsAfter('ab😀def', 2)).toBe(4);
		expect(charsAfter('ab', 2)).toBe(0);
	});
});

describe('oneLine', () => {
	it('joins lines and runs of spaces, and trims the ends', () => {
		expect(oneLine('  a\r\n\tb   c \n')).toBe('a b c');
	});
});
