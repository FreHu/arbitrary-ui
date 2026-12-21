import { describe, expect, it } from 'vitest';
import { dedentDiff } from './diff-dedent';
import { markdownHtml } from '../markdown';

const lines = (...l: string[]) => l.join('\n');

describe('dedentDiff', () => {
	it('removes the indentation every line shares after its marker', () => {
		expect(
			dedentDiff(
				lines(
					'         const rows = read(sheet);',
					'-        return rows;',
					'+        if (!rows.length) return [];',
					'+        return rows.map(trim);',
					'         }'
				)
			)
		).toBe(
			lines(
				' const rows = read(sheet);',
				'-return rows;',
				'+if (!rows.length) return [];',
				'+return rows.map(trim);',
				' }'
			)
		);
	});

	it('keeps deeper lines deeper', () => {
		expect(dedentDiff(lines('-    a', '+    b', '+      c'))).toBe(
			lines('-a', '+b', '+  c')
		);
	});

	it('leaves headers out of the count and as they are', () => {
		const diff = lines(
			'diff --git a/x.ts b/x.ts',
			'index 1234567..89abcde 100644',
			'--- a/x.ts',
			'+++ b/x.ts',
			'@@ -10,2 +10,2 @@ function read() {',
			'     keep();',
			'-    old();',
			'+    fresh();',
			'\\ No newline at end of file'
		);
		expect(dedentDiff(diff)).toBe(
			lines(
				'diff --git a/x.ts b/x.ts',
				'index 1234567..89abcde 100644',
				'--- a/x.ts',
				'+++ b/x.ts',
				'@@ -10,2 +10,2 @@ function read() {',
				' keep();',
				'-old();',
				'+fresh();',
				'\\ No newline at end of file'
			)
		);
	});

	it('reads --- inside a hunk as a removed line, which counts', () => {
		// A removed `-- note` at the start of its line: no indentation all lines share.
		const diff = lines('@@ -1,2 +1 @@', '-    a', '--- note', '+    b');
		expect(dedentDiff(diff)).toBe(diff);
	});

	it('strips a mixed prefix only where every line writes it the same', () => {
		expect(dedentDiff(lines('-\t  a', '+\t b'))).toBe(lines('- a', '+b'));
		expect(dedentDiff(lines('-\t\ta', '+        b'))).toBe(
			lines('-\t\ta', '+        b')
		);
	});

	it('leaves a flush diff unchanged', () => {
		const diff = lines('@@ -1 +1 @@', ' keep', '-old', '+new');
		expect(dedentDiff(diff)).toBe(diff);
	});

	it('skips blank lines and lines blank after their marker', () => {
		expect(dedentDiff(lines('-    a', '', '+', '+  ', '+    b'))).toBe(
			lines('-a', '', '+', '+', '+b')
		);
	});

	it('keeps Windows line endings', () => {
		expect(dedentDiff('-    a\r\n+    b\r\n')).toBe('-a\r\n+b\r\n');
	});

	it('leaves text with a line that has no marker alone', () => {
		const text = lines('-    a', 'plain words', '+    b');
		expect(dedentDiff(text)).toBe(text);
	});
});

describe('a diff code block in markdown', () => {
	it('shows flush after its markers', () => {
		const html = markdownHtml(
			'```diff\n-        old();\n+        fresh();\n```\n'
		);
		expect(html).not.toContain('        old');
		expect(html).toMatch(/-(<[^>]*>)*old\(\)/);
	});

	it('leaves other languages alone', () => {
		const html = markdownHtml('```ts\n-        old();\n```\n');
		// Its text, which is the same whether the grammars that color it have loaded or not.
		expect(html.replace(/<[^>]*>/g, '')).toContain('-        old();');
	});
});
