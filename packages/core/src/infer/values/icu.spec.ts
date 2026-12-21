import { beforeAll, describe, expect, it } from 'vitest';
import { icuPieces, icuTokens, isIcu } from './icu';
import { loadSyntax, syntaxHtml, syntaxTokens } from './highlight';

beforeAll(loadSyntax);

/** Lists the colored pieces as `kind text`, the braces and commas left out. */
const pieces = (text: string) =>
	icuPieces(text)
		.filter(([, , kind]) => kind !== 'delimiter')
		.map(([start, end, kind]) => `${kind} ${text.slice(start, end)}`);

/** Lists the braces of `text` in no colored piece. */
const leftBraces = (text: string) =>
	icuTokens(text).flatMap((p) => (p.kind ? [] : (p.text.match(/[{}]/g) ?? [])));

describe('an ICU message colored', () => {
	it('tells its arguments, types, branches and numbers from the words', () => {
		expect(
			pieces(
				'{count, plural, offset:1 =0 {nobody} one {# order} other {# of them}}'
			)
		).toEqual([
			'variable count',
			'keyword plural',
			'keyword offset:',
			'number 1',
			'number =0',
			'type one',
			'variable #',
			'type other',
			'variable #'
		]);
		expect(
			pieces('Hello {name}, you owe {sum, number, ::currency/EUR}')
		).toEqual([
			'variable name',
			'variable sum',
			'keyword number',
			'string ::currency/EUR'
		]);
		expect(pieces("On {d, date, d 'of' {x} MMM} at {t, time}.")).toEqual([
			'variable d',
			'keyword date',
			"string d 'of' {x} MMM",
			'variable t',
			'keyword time'
		]);
	});

	it('follows branches in branches, `#` only where a plural counts', () => {
		const nested =
			'{who, select, her {{n, plural, one {# her} other {#}} #1} other {# {n}}} #';
		expect(pieces(nested)).toEqual([
			'variable who',
			'keyword select',
			'type her',
			'variable n',
			'keyword plural',
			'type one',
			'variable #',
			'type other',
			'variable #',
			'type other',
			'variable n'
		]);
		expect(leftBraces(nested)).toEqual([]);
	});

	it('reads quoted text, and an apostrophe as one', () => {
		expect(pieces("don't '{'n'}' it''s {n}")).toEqual([
			"escape '{'",
			"escape '}'",
			"escape ''",
			'variable n'
		]);
		expect(pieces("{n, plural, other {'#' # '{a''b}' z}}").slice(3)).toEqual([
			"escape '#'",
			'variable #',
			"escape '{a''b}'"
		]);
	});

	it('reads tags', () => {
		expect(pieces('See <b>{n}</b><br/> 1 < 2')).toEqual([
			'function <b>',
			'variable n',
			'function </b>',
			'function <br/>'
		]);
	});

	it('leaves braces that hold no argument plain', () => {
		for (const text of [
			'{a, b}',
			'{ two words }',
			'{}',
			'{{name}} and {{ other }}',
			'%{name}',
			'{"a": 1}',
			'}',
			'{ {'
		])
			expect(pieces(text), text).toEqual([]);
		expect(pieces('{not this} but {that}')).toEqual(['variable that']);
	});

	it('keeps coloring what is still being typed, and every character', () => {
		const whole =
			"{who, select, her {{n, plural, offset:1 one {<b>#</b> '{x}'} other {{d, date, ::yMd}}}} other {it''s}}";
		for (let i = 0; i <= whole.length; i++) {
			const text = whole.slice(0, i);
			expect(
				icuTokens(text)
					.map((p) => p.text)
					.join('')
			).toBe(text);
			if (i > 1) expect(pieces(text)[0]).toMatch(/^variable w/);
		}
		for (const text of [
			'',
			'\r\n',
			"'",
			"'{",
			'{a,',
			'{a, plural',
			'{a, plural,}',
			'{a, number',
			'{a, plural x {b}} c',
			'<',
			'}}{{',
			'{a, select, {b} } }'
		])
			expect(
				icuTokens(text)
					.map((p) => p.text)
					.join('')
			).toBe(text);
	});

	it('takes deep and long messages in one pass', () => {
		const deep = '{n, plural, other {'.repeat(20_000);
		expect(icuPieces(deep).length).toBe(20_000 * 7);
		expect(icuPieces('{a'.repeat(50_000)).length).toBeGreaterThan(0);
		expect(isIcu('{a, '.repeat(50_000))).toBe(false);
	}, 2000);

	it('leaves no brace uncolored in our own catalogs', () => {
		const catalogs = import.meta.glob<Record<string, string>>(
			'../../../../*/src/i18n/{en,cs,sk,uk}.json',
			{ eager: true, import: 'default' }
		);
		const messages = Object.values(catalogs).flatMap((c) => Object.values(c));
		expect(messages.length).toBeGreaterThan(1000);
		// Escaped braces color as the quoted text they are.
		expect(messages.filter((m) => leftBraces(m).length)).toEqual([]);
	});

	it('is a language a fence can name', () => {
		const text = '{n, plural, one {a day} other {# days}}';
		expect(syntaxTokens(text, 'icu')).toEqual(
			// Neighbors of one kind join there.
			expect.arrayContaining([
				{ text: 'n', kind: 'variable' },
				{ text: 'plural', kind: 'keyword' },
				{ text: 'a day' }
			])
		);
		expect(syntaxHtml(text, 'ICU')).toContain(
			'au-syntax-keyword">plural</span>'
		);
	});
});

describe('a text that says it is ICU', () => {
	it('holds an argument with branches', () => {
		for (const text of [
			'{count, plural, one {# order} other {# orders}}',
			'You have {n,plural,=0{none}other{#}} left',
			'{n, selectordinal, few {#rd} other {#th}}',
			'{ n , plural , offset:1 =1 {you} other {you and #} }',
			'{who, select, female {She} male {He} other {They}} left',
			'{n, plural,\n  one {a}\n  other {b}\n}'
		])
			expect(isIcu(text), text).toBe(true);
	});

	it('is not prose, JSON, code or another template', () => {
		for (const text of [
			'Hello {name}',
			'Pay {sum, number, ::currency/EUR}',
			'Use a plural, one {or more} of them',
			'{red, select, green}',
			'{"count": {"plural": 1, "one": {"other": 2}}}',
			'{plural: {one: "a", other: "b"}}',
			'.count { color: red } .other { color: blue }',
			'@media print { a, select, option { display: none } .other { top: 0 } }',
			'{{count}} orders {{#if plural}}one{{else}}other{{/if}}',
			'{% if n == 1 %}one{% else %}other{% endif %}',
			'f"{count:,} {plural} {one}"',
			"'{0}, {1}'.format(plural, one)",
			'query { id, select, items { id } }',
			'const { count, plural, one } = other;',
			'function f() { a, plural, b { } }'
		])
			expect(isIcu(text), text).toBe(false);
	});
});
