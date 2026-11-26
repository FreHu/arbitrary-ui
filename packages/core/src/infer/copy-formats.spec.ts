import { describe, expect, it } from 'vitest';
import { toHtmlTable, toMarkdownTable, type ShownCell } from './copy-formats';

const cell = (text: string, numeric = false): ShownCell => ({ text, numeric });
const headers = ['City', 'Amount'];
const rows = [
	[cell('Brno'), cell('1 830,91 €', true)],
	[cell('A <b> & "c"'), cell('', true)]
];

describe('an HTML table', () => {
	it('escapes what the cells hold and lines numbers up right, a column of them from its heading', () => {
		const html = toHtmlTable(headers, rows);
		expect(html).toContain('A &lt;b&gt; &amp; &quot;c&quot;');
		expect(html).not.toContain('<b>');
		const aligns = (tag: string) =>
			[...html.matchAll(new RegExp(`<${tag} [^>]*text-align:(\\w+)`, 'g'))].map(
				(m) => m[1]
			);
		expect(aligns('th')).toEqual(['left', 'right']);
		expect(aligns('td').slice(0, 2)).toEqual(['left', 'right']);
	});

	it('keeps a line break in a cell as one', () => {
		expect(toHtmlTable(['Note'], [[cell('one\ntwo')]])).toContain('one<br>two');
	});
});

describe('a Markdown table', () => {
	it('writes a GitHub table, numbers right, pipes and breaks kept inside their cell', () => {
		expect(
			toMarkdownTable(
				['Name', 'Total'],
				[
					[cell('a|b'), cell('10', true)],
					[cell('x\ny'), cell('2', true)]
				]
			)
		).toBe(
			'| Name | Total |\n| --- | ---: |\n| a\\|b | 10 |\n| x<br>y | 2 |\n'
		);
	});
});
