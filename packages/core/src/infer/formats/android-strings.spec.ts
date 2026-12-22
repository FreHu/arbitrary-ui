import { describe, expect, it } from 'vitest';
import { androidLanguage, androidStrings } from './android-strings';

const read = (inside: string, attributes = '') =>
	androidStrings(
		`<?xml version="1.0" encoding="utf-8"?>\n<resources${attributes}>${inside}</resources>`
	)!;
const text = (inside: string) =>
	read(`<string name="t">${inside}</string>`).texts.string.t;

describe('androidStrings', () => {
	it.each([
		['Save', 'Save'],
		['', ''],
		[String.raw`Don\'t \"stop\"\nnow`, 'Don\'t "stop"\nnow'],
		['one\n\t\ttwo', 'one two'],
		['"  kept  "', '  kept  '],
		['Fish &amp; chips&#8230; &#xA9;', 'Fish & chips… ©'],
		[String.raw`\u00a9 \@home`, '© @home'],
		['Read <b>%1$s</b> now', 'Read <b>%1$s</b> now'],
		['<![CDATA[<a href="x">%s</a>]]>', '<a href="x">%s</a>'],
		[
			'By <xliff:g id="who" example="a > b">%1$s</xliff:g>, <xliff:g id="when"/>today',
			'By %1$s, today'
		],
		['Prix&#160;: %s €', 'Prix : %s €'],
		['100 % &app_name;', '100 % &app_name;']
	])('reads %j as Android shows it', (written, shown) => {
		expect(text(written)).toBe(shown);
	});

	it('names texts by kind and name: a plural’s forms by quantity, an array’s items by place', () => {
		const { texts, places } = read(`
	<color name="red">#f00</color>
	<string name="title">Orders</string>
	<plurals name="items"><item quantity="one">%d item</item><item quantity="other">%d items</item></plurals>
	<string-array name="days"><item>Mon</item><item>Tue</item></string-array>`);
		expect(texts).toEqual({
			string: { title: 'Orders' },
			plurals: { items: { one: '%d item', other: '%d items' } },
			'string-array': { days: { 0: 'Mon', 1: 'Tue' } }
		});
		expect(places.get('plurals\u0000items\u0000other')).toEqual([
			'resources',
			'plurals',
			0,
			'item',
			1
		]);
	});

	it('lists what no other language needs', () => {
		const { optional } = read(`
	<string name="title">Orders</string>
	<string name="url" translatable="false">https://example.com</string>
	<string name="lint" tools:ignore="MissingTranslation,Typos">x</string>
	<string name="ok">@android:string/ok</string>
	<string-array name="keys"><item>@string/title</item></string-array>`);
		expect([...optional]).toEqual([
			'string\u0000url',
			'string\u0000lint',
			'string\u0000ok',
			'string-array\u0000keys'
		]);
		expect(
			read('<string name="a">A</string>', ' translatable="false"').optional.size
		).toBe(1);
	});

	it('is nothing for other XML', () => {
		expect(androidStrings('<rss/>')).toBeUndefined();
	});
});

describe('androidLanguage', () => {
	it.each([
		['values', 'values'],
		['values-cs', 'cs'],
		['values-pt-rBR', 'pt-BR'],
		['values-b+sr+Latn', 'sr-Latn'],
		['values-b+es+419', 'es-419'],
		['values-in', 'in'],
		['values-iw', 'iw']
	])('%s is %s', (folder, language) => {
		expect(androidLanguage(folder)).toBe(language);
	});

	it.each([
		'values-night',
		'values-v21',
		'values-land',
		'values-sw600dp',
		'values-car',
		'values-cs-night',
		'values-b+nothing',
		'drawable-cs',
		'cs'
	])('%s is none', (folder) => {
		expect(androidLanguage(folder)).toBeUndefined();
	});
});
