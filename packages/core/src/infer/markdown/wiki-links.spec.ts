// Note apps' links between notes, `[[…]]` and `![[…]]`: what they become in the HTML, which ones show a
// file in place, and what a reader sees of them where the text is read without its markup.
import { describe, expect, it } from 'vitest';
import { markdownGlimpse, markdownHtml, parseMarkdown } from '../markdown';
import { wikiHref, wikiShown, wikiSize, wikiTarget } from './wiki-links-html';

const html = (text: string) => markdownHtml(text).trim();

describe('a link between notes', () => {
	it('links to the note by its name, shown as written', () => {
		expect(html('See [[Shelf plan]].')).toBe(
			'<p>See <a href="Shelf%20plan.md">Shelf plan</a>.</p>'
		);
	});

	it('shows the text after | in its place', () => {
		expect(html('[[Shelf plan|the plan]]')).toBe(
			'<p><a href="Shelf%20plan.md">the plan</a></p>'
		);
	});

	it('goes to a heading by its anchor, in another note or this one', () => {
		expect(html('[[Shelf plan#Zone C]]')).toBe(
			'<p><a href="Shelf%20plan.md#zone-c">Shelf plan › Zone C</a></p>'
		);
		expect(html('[[#Zone C]]')).toBe('<p><a href="#zone-c">Zone C</a></p>');
	});

	it('keeps a path and a file of its own kind; a block reference is the note alone', () => {
		expect(html('[[notes/Zone C]]')).toBe(
			'<p><a href="notes/Zone%20C.md">notes/Zone C</a></p>'
		);
		expect(html('[[stock.csv]]')).toBe(
			'<p><a href="stock.csv">stock.csv</a></p>'
		);
		expect(html('[[Shelf plan#^a1b2]]')).toBe(
			'<p><a href="Shelf%20plan.md">Shelf plan</a></p>'
		);
	});

	it('reads `\\|` in a table cell as the separator, the cell kept whole', () => {
		expect(html('| Where |\n| --- |\n| [[Shelf plan\\|plan]] |')).toContain(
			'<td><a href="Shelf%20plan.md">plan</a></td>'
		);
	});

	it('leaves what is no such link as it was: unclosed, over a line, empty, in code, a table of contents', () => {
		expect(html('[[Shelf plan')).toBe('<p>[[Shelf plan</p>');
		expect(html('[[Shelf\nplan]]')).not.toContain('<a');
		expect(html('[[]]')).not.toContain('<a');
		expect(html('`[[Shelf plan]]`')).toBe('<p><code>[[Shelf plan]]</code></p>');
		expect(html('[[toc]]')).not.toContain('<a');
		expect(html('[[_TOC_]]')).not.toContain('href');
	});

	it('shows a table of contents marker as written, its underscores no italics', () => {
		expect(html('See [[_TOSP_]] and [[_TOC_]].')).toBe(
			'<p>See [[_TOSP_]] and [[_TOC_]].</p>'
		);
	});

	it('leaves markdown links and footnotes as they were', () => {
		expect(html('[plan](plan.md) and [^1]\n\n[^1]: Note.')).toContain(
			'<a href="plan.md">plan</a>'
		);
		expect(html('![floor](floor.png)')).toBe(
			'<p><img src="floor.png" alt="floor" /></p>'
		);
	});
});

describe('a file shown in place', () => {
	it('shows a picture as itself, at the size after |', () => {
		expect(html('![[floor plan.png]]')).toBe(
			'<p><img src="floor%20plan.png" alt="floor plan.png" /></p>'
		);
		expect(html('![[floor.png|300]]')).toBe(
			'<p><img src="floor.png" alt="floor.png" width="300" /></p>'
		);
		expect(html('![[floor.png|300x200]]')).toContain(
			'width="300" height="200"'
		);
		expect(html('![[floor.png|The floor]]')).toBe(
			'<p><img src="floor.png" alt="The floor" /></p>'
		);
	});

	it('shows a note or a data file alone in its paragraph as an embed', () => {
		const { blocks } = parseMarkdown(
			'# Report\n\n![[Shelf plan]]\n\n![[data/stock.csv|Stock]]\n'
		);
		expect(
			blocks.filter((b) => b.kind === 'embed').map((b) => [b.path, b.caption])
		).toEqual([
			['Shelf plan.md', 'Shelf plan'],
			['data/stock.csv', 'Stock']
		]);
	});

	it('shows a whole note for one of its headings', () => {
		const [, embed] = parseMarkdown('# R\n\n![[Shelf plan#Zone C]]\n').blocks;
		expect(embed).toMatchObject({
			kind: 'embed',
			path: 'Shelf plan.md',
			caption: 'Shelf plan'
		});
	});

	it('links to a note in a line of text, and to a file of no kind it reads', () => {
		expect(html('Read ![[Shelf plan]] first.')).toBe(
			'<p>Read <a href="Shelf%20plan.md">Shelf plan</a> first.</p>'
		);
		const { blocks } = parseMarkdown('![[talk.pdf]]\n');
		expect(blocks.map((b) => b.kind)).toEqual(['text']);
	});
});

describe('a block id', () => {
	it('ends its paragraph or item unseen; elsewhere it stays text', () => {
		expect(html('Scan every carton. ^count-rule')).toBe(
			'<p>Scan every carton.</p>'
		);
		expect(html('- Wet: refuse it. ^wet')).toBe(
			'<ul>\n<li>Wet: refuse it.</li>\n</ul>'
		);
		expect(html('2^10 is 1024 ^ not this')).toBe(
			'<p>2^10 is 1024 ^ not this</p>'
		);
	});
});

describe('what a reader sees of it, as text', () => {
	it('glimpses its text or its name, not its brackets', () => {
		expect(
			markdownGlimpse('[[Shelf plan|the plan]] and [[Zone C#Top]]', String)
		).toBe('the plan and Zone C › Top');
	});
});

describe('its parts', () => {
	it('reads a target', () => {
		expect(wikiTarget('Shelf plan#Zone C')).toEqual({
			file: 'Shelf plan.md',
			heading: 'Zone C'
		});
		expect(wikiTarget('#Zone C')).toEqual({ heading: 'Zone C' });
		expect(wikiTarget('v2 notes.md')).toEqual({
			file: 'v2 notes.md',
			heading: undefined
		});
		expect(wikiTarget('floor.png')).toEqual({
			file: 'floor.png',
			heading: undefined
		});
	});

	it('writes an address and a name', () => {
		expect(wikiHref({ file: 'a b/c.md', heading: 'Über alles' })).toBe(
			'a%20b/c.md#über-alles'
		);
		expect(wikiShown('Shelf plan#^a1b2')).toBe('Shelf plan');
	});

	it('reads a size only from numbers', () => {
		expect(wikiSize('300')).toEqual({ width: 300, height: undefined });
		expect(wikiSize('300x200')).toEqual({ width: 300, height: 200 });
		expect(wikiSize('floor')).toBeUndefined();
	});
});
