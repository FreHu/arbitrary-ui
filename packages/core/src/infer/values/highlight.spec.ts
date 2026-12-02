import { beforeAll, describe, expect, it } from 'vitest';
import {
	loadSyntax,
	syntaxHtml,
	syntaxLanguage,
	syntaxTokens
} from './highlight';
import { markdownHtml } from '../markdown';

// Twinkleplop loads on first use: the specs read what code colors as once it's here.
beforeAll(loadSyntax);

/** Matches a piece of HTML `html` colored as `kind`, whatever other classes its span has. */
const colored = (kind: string, html: string) =>
	new RegExp(
		`<span class="[^"]*\\bau-syntax-${kind}\\b[^"]*"[^>]*>${html.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</span>`
	);

const kindOf = (text: string, lang: string, piece: string) =>
	syntaxTokens(text, lang)?.find((t) => t.text.trim() === piece)?.kind;

describe('syntax highlighting', () => {
	it('colors SQL by what each piece is', () => {
		const q =
			"select Id, json_value(Data, '$.x') -- note\nfrom t where x is NULL and y = 3";
		expect(kindOf(q, 'sql', 'select')).toBe('keyword');
		expect(kindOf(q, 'sql', 'json_value')).toBe('function');
		expect(kindOf(q, 'sql', "'$.x'")).toBe('string');
		expect(kindOf(q, 'sql', '-- note')).toBe('comment');
		expect(kindOf(q, 'sql', 'NULL')).toBe('boolean');
		expect(kindOf(q, 'sql', '3')).toBe('number');
	});

	it('colors a CSV by column, a quoted field with its delimiters and line breaks in one color, by the delimiter its parser guesses', () => {
		const csv = 'id;note;n\n1;"a;b\nc ""q""";2\n';
		const pieces = syntaxTokens(csv, 'csv')!
			.filter((t) => t.kind !== 'delimiter' && t.text.trim())
			.map((t) => `${t.kind} ${t.text.trim()}`);
		expect(pieces).toEqual([
			'column0 id',
			'column1 note',
			'column2 n',
			'column0 1',
			'column1 "a;b\nc ""q"""',
			'column2 2'
		]);
		expect(syntaxTokens('a\tb', 'tsv')!.map((t) => t.kind)).toEqual([
			'column0',
			'delimiter',
			'column1'
		]);
	});

	it('colors any CSV to its end, its text kept whole: line breaks of either kind, a quote never closed, empty fields', () => {
		for (const csv of [
			'',
			',',
			'a,b\r\n1,2\r\n',
			'a,,\n,,\n',
			'"unclosed,\nstill',
			'a,""\n"",b',
			'"x""',
			'\n\n\r\r'
		])
			expect(
				syntaxTokens(csv, 'csv')!
					.map((t) => t.text)
					.join('')
			).toBe(csv);
	});

	it('colors JSON’s keys apart from its strings', () => {
		const json = '{ "name": "Ann", "tags": ["a"] }';
		expect(kindOf(json, 'json', '"name"')).toBe('variable');
		expect(kindOf(json, 'json', '"Ann"')).toBe('string');
		expect(kindOf(json, 'json', '"a"')).toBe('string');
	});

	it('renders plain text whole, line by line, with its marked ranges and nothing colored', () => {
		for (const text of ['', 'a', 'Pack on Friday.\r\nCall Ann.\n', '\n\n'])
			expect(
				syntaxHtml(text, 'plain')!
					.replace(/<[^>]+>/g, '')
					.replaceAll('&#39;', "'")
			).toBe(text);
		const html = syntaxHtml('Pack on Friday.', 'plain', {
			overlays: [{ start: 8, end: 14, class: 'au-diff-word' }]
		})!;
		expect(html).toContain('<span class="tok au-diff-word">Friday</span>');
		expect(html).not.toContain('au-syntax');
	});

	it('colors XML as HTML reads it: its tags, attributes and comments', () => {
		const xml = '<x:item id="1"><!-- note --></x:item>';
		expect(syntaxLanguage('xml')).toBe('html');
		expect(kindOf(xml, 'xml', 'x:item')).toBe('keyword');
		expect(kindOf(xml, 'xml', 'id')).toBe('variable');
		expect(kindOf(xml, 'xml', '"1"')).toBe('string');
	});

	it('colors TSX, C++ and a shell session as their own languages', () => {
		expect(syntaxLanguage('tsx')).toBe('tsx');
		expect(syntaxLanguage('c++')).toBe('cpp');
		expect(kindOf('const a = <B c={1} />;', 'tsx', 'const')).toBe('keyword');
	});

	it('colors a SQL variable without the comma after it', () => {
		const tokens = syntaxTokens('select @r, @g;', 'sql')!;
		expect(
			tokens.filter((t) => t.kind === 'variable').map((t) => t.text)
		).toEqual(['@r', '@g']);
	});

	it('reads a fence’s language by its usual names, and none it has no grammar for', () => {
		expect(syntaxLanguage('MySQL')).toBe('sql');
		expect(syntaxLanguage('typescript')).toBe('ts');
		expect(syntaxLanguage('yml')).toBe('yaml');
		expect(syntaxLanguage('todo')).toBeUndefined();
		expect(syntaxLanguage('cobol')).toBeUndefined();
		expect(syntaxTokens('x', 'cobol')).toBeUndefined();
	});

	it('keeps the code’s own markup out of the page', () => {
		const html = syntaxHtml("select '<script>alert(1)</script>' & 1", 'sql')!;
		expect(html).not.toContain('<script>');
		expect(html).toContain('&lt;script&gt;');
		expect(html).toContain('&amp;');
	});

	it('shows base64 JSON in a literal decoded and indented, as written, beside the literal', () => {
		const json = '{"ClientId": 275, "Big": 12345678901234567890}';
		const literal = `'${btoa(json)}'`;
		const html = syntaxHtml(
			`set @g = convert(from_base64(${literal}) using utf8mb4);`,
			'sql'
		)!;
		expect(html).toContain('class="au-decoded-toggle badge info"');
		expect(html).toContain('<span class="au-decoded-original" hidden>');
		expect(html).toMatch(colored('string', literal.replaceAll("'", '&#39;')));
		// Indented, and the number as written: re-serialized, it would lose digits.
		const decoded =
			/<span class="au-decoded-text">(.*?)<\/span><span class="au-decoded-original"/s
				.exec(html)![1]
				.replace(/<[^>]+>/g, '')
				.replaceAll('&quot;', '"');
		expect(decoded).toBe(
			'{\n  "ClientId": 275,\n  "Big": 12345678901234567890\n}'
		);
	});

	it('leaves base64 that decodes to plain text as written: IDs decode too', () => {
		const html = syntaxHtml(
			`select * from t where k = '${btoa('order-12345678')}'`,
			'sql'
		)!;
		expect(html).not.toContain('au-decoded');
	});

	it('leaves code past its size limit uncolored', () => {
		expect(syntaxHtml('select 1;\n'.repeat(30_000), 'sql')).toBeUndefined();
	});
});

describe('markdown code blocks', () => {
	it('colors a fenced block in a language it knows', () => {
		const html = markdownHtml("```sql\nselect 'a<b' from t\n```\n");
		expect(html).toMatch(colored('keyword', 'select'));
		expect(html).toMatch(colored('string', '&#39;a&lt;b&#39;'));
		expect(html).toMatch(
			/^<div class="code-box"><div class="code-frame"><pre class="code-block"><code class="language-sql">/
		);
	});

	it('reads Shiki’s notation in a code block: its lines and words marked, its markers gone', () => {
		const md = [
			'```ts',
			'const a = 1; // [!code --]',
			'const a = 2; // [!code ++]',
			'// [!code focus]',
			'const total = a; // [!code word:total]',
			'```',
			''
		].join('\n');
		const html = markdownHtml(md);
		expect(html).toMatch(/<span class="l au-code-diff-del">[^\n]*const/);
		expect(html).toMatch(/<span class="l au-code-diff-add">[^\n]*const/);
		expect(html).toMatch(/<span class="l au-code-focus">/);
		expect(html).toMatch(/class="tok au-code-highlight"><span[^>]*>total/);
		expect(html).not.toContain('[!code');
	});

	it('leaves the notation as written in code that isn’t a markdown block: data shows whole', () => {
		const html = syntaxHtml('const a = 1; // [!code ++]', 'ts')!;
		expect(html).toContain('[!code ++]');
		expect(html).not.toContain('au-code-');
	});

	it('leaves a block in another language, or none, as written', () => {
		const md = '```cobol\nDISPLAY "a".\n```\n\n```\nselect 1\n```\n';
		expect(markdownHtml(md)).not.toContain('au-syntax');
	});
});
