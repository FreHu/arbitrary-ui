import { describe, expect, it } from 'vitest';
import { editProse, proseSource } from '../edit-prose';
import {
	markdownDocHtml,
	markdownHeadings,
	markdownLayout,
	markdownSearchShape,
	parseMarkdown
} from '../markdown';

/** Lists the parts of the first text block as written. */
const parts = (md: string) =>
	markdownLayout(md).blocks[0].parts?.map((p) => md.slice(p.start, p.end));
const kinds = (md: string) => parseMarkdown(md).blocks.map((b) => b.kind);

describe('the parts of a text with HTML in it', () => {
	it.each([
		['a comment is none', 'A\n\n<!-- x\n\ny -->\n\nB\n', ['A', 'B']],
		[
			'a block of HTML is one',
			'A\n\n<p align="center">\n  <img src="a.png">\n</p>\n\nB\n',
			['A', '<p align="center">\n  <img src="a.png">\n</p>', 'B']
		],
		[
			'a lone image is one',
			'<img src="a.png">\n\nB\n',
			['<img src="a.png">', 'B']
		],
		[
			'one runs on to its closing tag, the markdown in it a part of it',
			'<details>\n<summary>S</summary>\n\n- a\n\n<details>\n\nb\n\n</details>\n\n</details>\n\nB\n',
			[
				'<details>\n<summary>S</summary>\n\n- a\n\n<details>\n\nb\n\n</details>\n\n</details>',
				'B'
			]
		],
		[
			'a paragraph that nothing closes ends by itself',
			'<p align="center">\n\nA\n\nB\n',
			['<p align="center">', 'A', 'B']
		],
		[
			'one ends at a closing tag in a line of text',
			'<details>\n<summary>S</summary><br>\n\nA\n\n<br></details>\n\nB `</div>`\n',
			[
				'<details>\n<summary>S</summary><br>\n\nA\n\n<br></details>',
				'B `</div>`'
			]
		],
		['a closing tag alone is one', 'A\n\n</div>\n\nB\n', ['A', '</div>', 'B']],
		[
			'tags in a comment, a script or a word open nothing',
			'<!-- <div> -->\n\nA\n\n<script>if (a<b) "<div>"</script>\n\nUse <id>\n',
			['A', '<script>if (a<b) "<div>"</script>', 'Use <id>']
		],
		[
			'a tag in an attribute opens nothing',
			'<img alt="<div>" src="a">\n\nB\n',
			['<img alt="<div>" src="a">', 'B']
		]
	])('%s', (_, md, expected) => expect(parts(md)).toEqual(expected));

	it('a table after a block of HTML is a table, one inside stays in it', () => {
		const table = '| a |\n| - |\n| 1 |\n';
		expect(kinds(`<div>x</div>\n\n${table}`)).toEqual(['text', 'table']);
		expect(kinds(`<p>\n\n${table}`)).toEqual(['text', 'table']);
		expect(kinds(`<div>\n\n${table}\n</div>\n\nB\n`)).toEqual(['text']);
	});

	it('HTML that never closes can’t be changed, nor what follows it; what is before it can', () => {
		const md = 'A\n\n<div>\n\nB\n\nC\n';
		expect(parts(md)).toEqual(['A', '<div>\n\nB\n\nC']);
		expect(proseSource(md, { block: 0, part: 0 })).toBe('A');
		expect(proseSource(md, { block: 0, part: 1 })).toBeUndefined();
	});

	it('a block of HTML is changed as any part, the rest proven to stay', () => {
		const md = 'A\n\n<div>\n\nB\n\n</div>\n\nC\n';
		const put = (to: string) => {
			const edit = editProse(md, { block: 0, part: 1 }, to);
			return edit.text ?? edit.refused;
		};
		expect(put('<div>\n\nX\n\n</div>')).toBe(md.replace('B', 'X'));
		expect(put('')).toBe('A\n\nC\n');
		expect(put('<div>\n\nB')).toBe('broke');
	});

	it('headings inside HTML are in the outline, its text found without its tags', () => {
		const doc = parseMarkdown(
			'# A\n\n<details title="t">\n\n## In <id>\n\n</details>\n\n## B\n'
		);
		expect(
			markdownHeadings(doc).map(({ text, level, part }) => [text, level, part])
		).toEqual([
			['A', 1, 0],
			['In <id>', 2, 1],
			['B', 2, 2]
		]);
		const [block] = markdownSearchShape(doc).blocks as { text: string[] }[];
		expect(block.text[1].split(/\s+/).filter(Boolean)).toEqual([
			'##',
			'In',
			'<id>'
		]);
	});

	it('each is marked in the HTML, counted anew after a table', () => {
		const md =
			'# A\n\n<!-- c -->\n\n<div>\n\nB\n\n</div>\n\n| a |\n| - |\n| 1 |\n\nC\n\nD\n';
		const sanitize = (h: string) => h.replace(/<!--[^]*?-->/g, '');
		const of = (markPlaces: boolean) =>
			markdownDocHtml(parseMarkdown(md), { sanitize, markPlaces }).blocks;
		const places = of(true).map((h) =>
			h?.match(/<!--au-part:\w+-->/g)?.map((m) => m.slice(12, -3))
		);
		expect(places).toEqual([['p0', 'x1'], undefined, ['p0', 'p1']]);
		const flat = (h?: string) =>
			h?.replace(/<!--.*?-->/g, '').replaceAll(/\s+/g, '');
		expect(of(true).map(flat)).toEqual(of(false).map(flat));
	});

	it('takes no longer the more HTML there is', () => {
		const md = `${'<p>\n\n'.repeat(3000)}${'<div>\n\n'.repeat(3000)}`;
		const start = performance.now();
		markdownLayout(md);
		expect(performance.now() - start).toBeLessThan(3000);
	});
});
