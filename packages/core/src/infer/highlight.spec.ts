import { describe, expect, it } from 'vitest';
import { syntaxHtml, syntaxLanguage, syntaxTokens } from './highlight';
import { markdownHtml } from './markdown';

const kindOf = (text: string, lang: string, piece: string) =>
	syntaxTokens(text, lang)?.find((t) => t.text.trim() === piece)?.kind;

describe('syntax highlighting', () => {
	it('colours SQL by what each piece is', () => {
		const q =
			"select Id, json_value(Data, '$.x') -- note\nfrom t where x is NULL and y = 3";
		expect(kindOf(q, 'sql', 'select')).toBe('keyword');
		expect(kindOf(q, 'sql', 'json_value')).toBe('function');
		expect(kindOf(q, 'sql', "'$.x'")).toBe('string');
		expect(kindOf(q, 'sql', '-- note')).toBe('comment');
		expect(kindOf(q, 'sql', 'NULL')).toBe('boolean');
		expect(kindOf(q, 'sql', '3')).toBe('number');
	});

	it('colours a SQL variable without the comma after it', () => {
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
		expect(html).toContain(literal);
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

	it('leaves code past its size limit uncoloured', () => {
		expect(syntaxHtml('select 1;\n'.repeat(30_000), 'sql')).toBeUndefined();
	});
});

describe('markdown code blocks', () => {
	it('colours a fenced block in a language it knows', () => {
		const html = markdownHtml('```sql\nselect "a<b" from t\n```\n');
		expect(html).toContain('<span class="au-syntax-keyword">select</span>');
		expect(html).toContain(
			'<span class="au-syntax-string">&quot;a&lt;b&quot;</span>'
		);
		expect(html).toMatch(
			/^<div class="code-box"><div class="code-frame"><pre class="code-block"><code class="language-sql">/
		);
	});

	it('leaves a block in another language, or none, as written', () => {
		const md = '```cobol\nDISPLAY "a".\n```\n\n```\nselect 1\n```\n';
		expect(markdownHtml(md)).not.toContain('au-syntax');
	});
});
