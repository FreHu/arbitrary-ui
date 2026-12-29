import { describe, expect, it } from 'vitest';
import {
	markdownDocHtml,
	markdownHiddenTexts,
	parseMarkdown
} from '../markdown';

const found = (md: string) =>
	markdownHiddenTexts(parseMarkdown(md))
		.flat()
		.map(({ kind, text }) => [kind, text]);

const MARKED = {
	markPlaces: true,
	sanitize: (h: string) => h.replace(/<!--[^]*?-->/g, '')
};

describe('the texts a markdown file hides', () => {
	it.each<[string, string, [string, string][]]>([
		['a comment', '<!-- a -->', [['comment', '<!-- a -->']]],
		['one in a line', 'a <!-- b --> c', [['comment', '<!-- b -->']]],
		[
			'one in a list, a quote and a block of HTML',
			'- a\n  <!-- b -->\n\n> <!-- c -->\n\n<div>\n<!-- d -->\n</div>\n',
			[
				['comment', '<!-- b -->'],
				['comment', '<!-- c -->'],
				['comment', '<!-- d -->']
			]
		],
		[
			'the comment made of a link',
			'[//]: # (note)',
			[['comment', '[//]: # (note)']]
		],
		[
			'those of a table, by row',
			'| a | b |\n| - | - |\n| 1 | [x](y "z") |\n| **c** <!-- d --> | 2 |\n| <!-- as written --> | [e](f) |\n',
			[
				['title', 'z'],
				['comment', '<!-- d -->']
			]
		],
		[
			"a title in a table's heading",
			'| [a](b "c") |\n| - |\n| 1 |\n',
			[['title', 'c']]
		],
		[
			'a cell past the last column',
			'| a |\n| - |\n| 1 | b |\n| 2 |\n',
			[['cell', 'b']]
		],
		[
			'what HTML says to programs',
			'a <?b c?> <!D e> <![CDATA[f]]>',
			[
				['html', '<?b c?>'],
				['html', '<!D e>'],
				['html', '<![CDATA[f]]>']
			]
		],
		[
			'the second of two alike',
			'[a] b[^1]\n\n[a]: c\n\n[a]: d "e"\n\n[^1]: f\n\n[^1]: g',
			[
				['definition', '[a]: d "e"'],
				['footnote', '[^1]: g']
			]
		],
		['a footnote nobody refers to', '[^1]: a', [['footnote', '[^1]: a']]],
		['an unused definition', '[a]: b', [['definition', '[a]: b']]],
		[
			'titles',
			'[a](b "c d") ![e](f "g") [h]\n\n[h]: i "j"\n',
			[
				['title', 'c d'],
				['title', 'g'],
				['title', 'j']
			]
		],
		['words on a fence', '```js do this\n1\n```', [['fence', 'do this']]],
		[
			'words on a data block’s fence',
			'```json #name do this\n[1]\n```',
			[['fence', 'do this']]
		],
		[
			'HTML left out with its text',
			'<script>run()</script>\n\na <svg><text>b</text></svg>',
			[
				['html', '<script>run()</script>'],
				['html', '<svg><text>b</text></svg>']
			]
		],
		[
			'words in an attribute',
			'<p title="t" data-x="do this" align="center">a</p>',
			[
				['title', 't'],
				['title', 'do this']
			]
		]
	])('%s', (_, md, expected) => expect(found(md)).toEqual(expected));

	it.each([
		['an empty comment, one of dashes', '<!-- -->\n\n<!-- ------ -->'],
		['a definition in use', '[a] [b][c] ![d]\n\n[a]: x\n[c]: y\n[d]: z'],
		['one a table refers to', '| a |\n| - |\n| [x][r] |\n\n[r]: y'],
		['one used past a table', '[r]\n\n| a |\n| - |\n| 1 |\n\n[r]: y'],
		['a footnote in use', 'a[^1]\n\n[^1]: b'],
		['a language and a name', '```js\n1\n```\n\n```json #x\n[1]\n```'],
		['HTML that shows, an icon', '<kbd>a</kbd> <svg><path d="M0 0"/></svg>'],
		['a comment in code', '`<!-- a -->`\n\n```html\n<!-- b -->\n```'],
		['looks and addresses', '<img src="a b" style="color: red" alt="c d">']
	])('are none in %s', (_, md) => expect(found(md)).toEqual([]));

	it('have a mark each in the HTML, by the block they are in', () => {
		const doc = parseMarkdown(
			'a <!-- b --> [c](d "e")\n\n<!-- f -->\n\n| a |\n| - |\n| 1 |\n\n![<!-- g -->h](i)\n\n```js x y\n1\n```\n'
		);
		const { blocks } = markdownDocHtml(doc, MARKED);
		expect(
			blocks.map((h) =>
				[...(h ?? '').matchAll(/<!--au-part:(\w+)-->/g)].map((m) => m[1])
			)
		).toEqual([
			['p0', expect.stringMatching(/^i/), expect.stringMatching(/^i/), 'h0'],
			[],
			['p0', expect.stringMatching(/^i/), expect.stringMatching(/^i/), 'p1']
		]);
		expect(
			markdownHiddenTexts(doc).map((b) => b.map((x) => x.part ?? 'inside'))
		).toEqual([['inside', 'inside', 0], [], expect.any(Array)]);
	});

	it('marks the place of each, past a definition only a table uses', () => {
		const doc = parseMarkdown(
			'- [a]: b\n- c <!-- d -->\n\n| [a] |\n| --- |\n| [a] |\n\ne <!-- f -->\n'
		);
		const { blocks } = markdownDocHtml(doc, MARKED);
		const texts = markdownHiddenTexts(doc);
		expect(texts.flat().map((h) => h.text)).toEqual([
			'<!-- d -->',
			'<!-- f -->'
		]);
		for (const [i, of] of texts.entries())
			for (const { event } of of)
				expect(blocks[i]).toContain(`<!--au-part:i${event}-->`);
	});

	it('reads what is never closed once', { timeout: 3000 }, () => {
		for (const part of [
			'<!--',
			'<?',
			'<!a',
			'<![CDATA[',
			'<svg>',
			'<svg ',
			'<a "'
		])
			expect(found(`<div>${part.repeat(20_000)}`).length).toBeLessThan(2);
	});
});
