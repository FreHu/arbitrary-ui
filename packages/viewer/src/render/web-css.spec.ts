// Stripping web addresses from CSS parses it with the browser's CSSStyleSheet and resolves them
// against the page's address: web-css.svelte.spec.ts covers that. Here, reading the addresses.
import { describe, expect, it } from 'vitest';
import { addressesIn, cssForPage } from './web-css';

describe('addressesIn', () => {
	it('lists every url(), quoted or not, and every string', () => {
		expect(
			addressesIn(
				`a { background: url(a.png); --b: url("b.png"); content: 'c'; } @import "d.css";`
			)
		).toEqual(['a.png', 'b.png', 'c', 'd.css']);
	});

	it('reads escapes as CSS does, in names and inside url() and strings', () => {
		expect(addressesIn(String.raw`u\72l(x.png) \75 rl(y.png)`)).toEqual([
			'x.png',
			'y.png'
		]);
		expect(addressesIn(String.raw`url('b\2e png') url(c\2e png)`)).toEqual([
			'b.png',
			'c.png'
		]);
	});

	it('takes url in any case', () => {
		expect(addressesIn('URL(a.png) Url( b.png )')).toEqual(['a.png', 'b.png']);
	});

	it('skips comments', () => {
		expect(addressesIn('/* url(a.png) "b" */ url(c.png) /* open')).toEqual([
			'c.png'
		]);
	});

	it('joins a string across an escaped line break and ends one at a bare line break', () => {
		expect(addressesIn('"a\\\nb"')).toEqual(['ab']);
		expect(addressesIn('"a\nb')).toEqual(['a']);
	});

	it('takes a name ending in url as no url()', () => {
		expect(addressesIn('myurl(a.png) url (b.png)')).toEqual([]);
	});

	it('reads an escape past the last character as the replacement character, not a crash', () => {
		expect(addressesIn(String.raw`"\110000"`)).toEqual(['�']);
		expect(addressesIn(String.raw`"\0"`)).toEqual(['�']);
	});
});

describe('cssForPage', () => {
	it('leaves CSS as written once web media is on', () => {
		const css = 'a { background: url(https://example.com/a.png); }';
		expect(cssForPage(css, true)).toBe(css);
	});

	it('leaves blank CSS as it is', () => {
		expect(cssForPage('  \n', false)).toBe('  \n');
	});
});
