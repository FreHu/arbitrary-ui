import { describe, expect, it } from 'vitest';
import { codeAs, detectCode, formatCode } from './code';

const css =
	'.hs-button{font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;margin:0;cursor:pointer}'
	+ '.hs-button:hover{background-color:#ff7a59;content:"a;b"}@media (max-width:400px){.x{display:none}}';

describe('code in strings', () => {
	it('leaves a test failure that prints objects in braces as text', () => {
		// Vitest's message for toEqual: a label and a colon before each brace, which no selector has.
		expect(
			detectCode(
				'AssertionError: expected { total: 121 } to deeply equal { total: 120 }\n\n- Expected\n+ Received\n\n  {\n-   "total": 120,\n+   "total": 121,\n  }'
			)
		).toBeUndefined();
		expect(
			detectCode(
				'@media screen and (min-width: 600px) { .a { color: red; } } .b { margin: 0; padding: 0 }'
			)
		).toBe('css');
	});

	it('recognizes CSS, HTML, XML and SQL; leaves prose and short strings alone', () => {
		expect(detectCode(css)).toBe('css');
		expect(
			detectCode(
				'<div class="a"><p>Hello there, this is a paragraph of an email body, sent weekly</p></div>'
			)
		).toBe('html');
		expect(
			detectCode(
				'<?xml version="1.0"?><root><item id="1">first</item><item id="2">second</item></root>'
			)
		).toBe('xml');
		expect(
			detectCode(
				"SELECT id, name FROM customers WHERE city = 'Prague; Brno' ORDER BY name LIMIT 10"
			)
		).toBe('sql');
		expect(
			detectCode(
				'Use the {name} placeholder: it is replaced by the customer name in every email we send.'
			)
		).toBeUndefined();
		expect(detectCode('.a{b:c}')).toBeUndefined();
	});
	it('leaves an ICU message alone, its branches holding a ";" and ending in ":"', () => {
		// A translation catalog's plural: each branch reads like a rule whose body has a colon.
		expect(
			detectCode(
				'{count, plural, one {Riadok má viac polí ako hlavička; tie za posledným stĺpcom sa nezobrazujú:}'
					+ ' few {{n} riadky majú viac polí ako hlavička; tie za posledným stĺpcom sa nezobrazujú:}'
					+ ' other {{n} riadkov má viac polí ako hlavička; tie za posledným stĺpcom sa nezobrazujú:}}'
			)
		).toBeUndefined();
		expect(
			detectCode(
				'.card { /* brand */ color: red; margin: 0 auto } .card-title { padding: 0 4px; border: none }'
			)
		).toBe('css');
	});
	it('leaves TypeScript errors alone, their quoted object types reading like rules', () => {
		for (const message of [
			"Object literal may only specify known properties, and 'name' does not exist in type '{ intlKey: string; route?: undefined; } | { intlKey: string; route: Route; }'.",
			"Argument of type '{ intlKey: string; }' is not assignable to parameter of type '{ intlKey: string; route: Route; }'.",
			"Type '{ id: number; name: string; tags: string[]; }' is missing the following properties from type 'Order': total, currency"
		])
			expect(detectCode(message)).toBeUndefined();
		expect(
			detectCode(
				'@keyframes spin{0%{transform:rotate(0)}100%{transform:rotate(360deg)}} a[href="x"]{color:red}'
			)
		).toBe('css');
	});
	it('recognizes one rule too long to close within what is read', () => {
		// A WordPress theme's custom properties: one `html body` rule, thousands of characters.
		const props = Array.from(
			{ length: 300 },
			(_, i) => `--wp--custom--color--brand--primary--${i}: #cf451a;`
		);
		expect(detectCode(`html body {\n  ${props.join('\n  ')}\n}`)).toBe('css');
	});
	it('lays CSS out one declaration per line, quotes and nesting kept', () => {
		expect(formatCode(css, 'css')).toBe(
			[
				'.hs-button {',
				'  font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;',
				'  margin:0;',
				'  cursor:pointer',
				'}',
				'.hs-button:hover {',
				'  background-color:#ff7a59;',
				'  content:"a;b"',
				'}',
				'@media (max-width:400px) {',
				'  .x {',
				'    display:none',
				'  }',
				'}'
			].join('\n')
		);
	});
	it('lays markup out one tag per line, nested tags indented', () => {
		expect(formatCode('<ul><li>One</li><li>Two<br/></li></ul>', 'html')).toBe(
			[
				'<ul>',
				'  <li>',
				'    One',
				'  </li>',
				'  <li>',
				'    Two',
				'    <br/>',
				'  </li>',
				'</ul>'
			].join('\n')
		);
	});
	it('starts each SQL clause on a new line, not inside strings', () => {
		expect(
			formatCode(
				"select id from t left join u on u.id = t.u where note = 'from where' order by id",
				'sql'
			)
		).toBe(
			[
				'select id',
				'from t',
				'left join u on u.id = t.u',
				"where note = 'from where'",
				'order by id'
			].join('\n')
		);
	});
});

describe('code in a language its file names', () => {
	// Braces and colons the CSS guess would take for rules.
	const ts = 'export const a = { b: 1 };\nfunction c() { return { d: 2 }; }\n';
	it('is taken as said, never guessed: a TypeScript file is TS, uncolored', () => {
		expect(codeAs(ts, 'ts', {}).code).toEqual({
			language: 'ts',
			lang: undefined,
			caption: 'TS · 61 B'
		});
	});
	it('is colored where it is a language the viewer knows', () => {
		expect(codeAs('a { color: red; }', 'CSS', {}).code?.lang).toBe('css');
	});
});
