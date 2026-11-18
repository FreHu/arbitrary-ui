import { afterAll, describe, expect, it } from 'vitest';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import {
	markdownHtml,
	markdownLayout
} from '@arbitrary-ui/core/infer/markdown';
import { mathCore } from './core';

install(mathCore);
afterAll(() => uninstall('math'));

const html = (md: string) => markdownHtml(md).replaceAll('\n', '⏎');

describe('formulas in markdown', () => {
	it('read $…$ in a line, and leave prices and spaced dollars as text', () => {
		expect(html('Reorder below $s = d \\cdot L$ units.')).toBe(
			'<p>Reorder below <code class="language-math">s = d \\cdot L</code> units.</p>'
		);
		expect(html('It costs $5 and $10.')).toBe('<p>It costs $5 and $10.</p>');
		expect(html('Between $ 1 and 2 $ dollars.')).toBe(
			'<p>Between $ 1 and 2 $ dollars.</p>'
		);
		expect(html('An escaped \\$x$ stays.')).toBe(
			'<p>An escaped $x$ stays.</p>'
		);
	});

	it('read GitLab’s $`…`$, $$…$$ in a line as displayed, and the TeX escaped', () => {
		expect(html('With $`a < b`$ ticks.')).toBe(
			'<p>With <code class="language-math">a &lt; b</code> ticks.</p>'
		);
		expect(html('So $$ \\frac{1}{2} $$ shows.')).toBe(
			'<p>So <code class="language-math-display"> \\frac{1}{2} </code> shows.</p>'
		);
	});

	it('read a $$ block as a math block, blank lines and pipes inside it kept', () => {
		expect(html('$$\na | b\n\nc\n$$\nAfter.')).toBe(
			'<div class="code-box"><div class="code-frame"><pre class="code-block"><code class="language-math">a | b⏎⏎c</code></pre></div></div>⏎<p>After.</p>'
		);
	});

	it('count a $$ block as one element for Alt+click', () => {
		const text = 'Intro.\n\n$$\nx^2\n$$\n\nEnd.\n';
		const parts = markdownLayout(text).blocks[0].parts!;
		expect(parts.map((p) => text.slice(p.start, p.end))).toEqual([
			'Intro.',
			'$$\nx^2\n$$',
			'End.'
		]);
	});
});
