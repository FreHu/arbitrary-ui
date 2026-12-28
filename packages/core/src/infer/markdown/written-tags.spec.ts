import { describe, expect, it } from 'vitest';
import {
	markdownGlimpse,
	markdownHeadings,
	markdownHtml,
	markdownLayout,
	parseMarkdown
} from '../markdown';

/** Gives markdown's HTML as the page's sanitizer gets it: `<` that is text is escaped there. */
const html = (md: string) =>
	markdownHtml(md, { sanitize: (h) => h }).replaceAll('\n', '⏎');
/** Writes text as HTML holds it. */
const text = (s: string) => s.replaceAll('<', '&lt;').replaceAll('>', '&gt;');

describe('text in angle brackets', () => {
	it.each([
		'Clone <repository-url> and set',
		'A List<int> of them',
		'@<Logistics Team>',
		'a </foo> b',
		'<package>name</package>',
		'cd <dir>/<your_name>',
		'Map<String> and Promise<T>',
		'set <key foo="bar"> here',
		'<seed-file>plan.md</seed-file>',
		'cd <path>',
		'<int>'
	])('shows as written: %s', (md) => {
		expect(html(md).replaceAll('&quot;', '"')).toBe(`<p>${text(md)}</p>`);
	});

	it.each([
		'Press <kbd>P</kbd>',
		'H<sub>2</sub>O<br>next',
		'<script>alert(1)</script>',
		'<IFRAME src="x"></IFRAME>',
		'a <svg><path d="M0"/></svg> b',
		'<img src=x onerror=alert(1)>',
		'see <!-- a note --> it'
	])('stays a tag for the sanitizer where the name is an element’s: %s', (md) =>
		expect(html(md)).toContain(md.replace(/^see | it$/g, ''))
	);

	it('an address in brackets stays a link', () => {
		expect(html('<https://a.b> and <me@a.b>')).toBe(
			'<p><a href="https://a.b">https://a.b</a> and <a href="mailto:me@a.b">me@a.b</a></p>'
		);
	});

	it.each([
		'<Tabs>\n<TabItem value="a">\n\nText\n\n</TabItem>\n</Tabs>',
		'New <Badge type="tip" /> here',
		'<my-widget a="b"></my-widget>',
		'A <Highlight>word</Highlight> here'
	])('a docs site’s component stays a tag: %j', (md) => {
		expect(html(md)).not.toContain('&lt;');
	});

	it('reads as markdown in a paragraph of its own', () => {
		const md = '<package>\nis **bold**\n\nNext.\n';
		expect(html(md)).toBe(
			'<p>&lt;package&gt;⏎is <strong>bold</strong></p>⏎<p>Next.</p>⏎'
		);
		expect(markdownLayout(md).blocks[0].parts).toHaveLength(2);
	});

	it('shows inside a block of HTML', () => {
		expect(
			html('<table><tr><td title="<b>">List<int></td></tr>\n</table>')
		).toBe('<table><tr><td title="<b>">List&lt;int&gt;</td></tr>⏎</table>');
	});

	it('opens nothing: a table after it is a table', () => {
		const doc = parseMarkdown('<div>a <int> b</div>\n\n| a |\n| - |\n| 1 |\n');
		expect(doc.blocks.map((b) => b.kind)).toEqual(['text', 'table']);
	});

	it('is in a heading’s name, a cell and a glimpse', () => {
		const doc = parseMarkdown('## Get <id>\n\n| a |\n| - |\n| <int> |\n');
		expect(markdownHeadings(doc)[0].text).toBe('Get <id>');
		expect(doc.blocks[1]).toMatchObject({ rows: [{ a: '<int>' }] });
		expect(markdownGlimpse('Use <id>', String)).toBe('Use <id>');
	});

	it('is read alike after a byte order mark, a quote and Windows’ line ends', () => {
		expect(html('\uFEFFA <int>')).toBe('<p>A &lt;int&gt;</p>');
		expect(html('> a\r\n> <int> <b>x</b>')).toContain('&lt;int&gt; <b>x</b>');
	});

	it('takes no longer the more tags there are', () => {
		const many = `${'<a <x y="'.repeat(4000)}\n\n${'<int> '.repeat(4000)}`;
		const start = performance.now();
		html(many);
		expect(performance.now() - start).toBeLessThan(2000);
	});
});
