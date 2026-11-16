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

	it('leaves code past its size limit uncoloured', () => {
		expect(syntaxHtml('select 1;\n'.repeat(30_000), 'sql')).toBeUndefined();
	});
});

describe('markdown code blocks', () => {
	it('colours a fenced block in a language it knows', () => {
		const html = markdownHtml('```sql\nselect "a<b" from t\n```\n');
		expect(html).toContain('<span class="au-syntax-keyword">select</span>');
		expect(html).toContain('<span class="au-syntax-string">"a&lt;b"</span>');
		expect(html).toMatch(/^<pre><code class="language-sql">/);
	});

	it('leaves a block in another language, or none, as written', () => {
		const md = '```cobol\nDISPLAY "a".\n```\n\n```\nselect 1\n```\n';
		expect(markdownHtml(md)).not.toContain('au-syntax');
	});
});
