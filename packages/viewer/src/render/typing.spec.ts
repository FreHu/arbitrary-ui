import { describe, expect, it } from 'vitest';
import { composing } from './typing';

describe('composing: whether a key is an input method’s', () => {
	it.each([
		['Enter while a word is composed', true, 229, true],
		['the key that ends a composition in Safari', false, 229, true],
		['a key a browser marks only as composed', true, 13, true],
		['Enter once the word is in', false, 13, false],
		['Esc with no word being composed', false, 27, false]
	])('%s', (_, isComposing, keyCode, expected) => {
		expect(composing({ isComposing, keyCode })).toBe(expected);
	});
});
