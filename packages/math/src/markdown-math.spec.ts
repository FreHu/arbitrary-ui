import { afterAll, describe, expect, it } from 'vitest';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import {
	markdownHeadings,
	markdownHtml,
	markdownLayout,
	parseMarkdown
} from '@arbitrary-ui/core/infer/markdown';
import { insertProse } from '@arbitrary-ui/core/infer/edit-prose';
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
			'<p>With <code class="language-math-ticks">a &lt; b</code> ticks.</p>'
		);
		expect(html('So $$ \\frac{1}{2} $$ shows.')).toBe(
			'<p>So <code class="language-math-display"> \\frac{1}{2} </code> shows.</p>'
		);
	});

	it('read a $$ block as a math block, blank lines and pipes inside it kept', () => {
		expect(html('$$\na | b\n\nc\n$$\nAfter.')).toBe(
			'<div class="code-box"><div class="code-frame"><pre class="code-block"><code class="language-math-display">a | b⏎⏎c</code></pre></div></div>⏎<p>After.</p>'
		);
	});

	/** Lists the formulas a text holds, in either kind of dollars. */
	const formulas = (md: string) =>
		[
			...markdownHtml(md).matchAll(/<code class="language-math[^>]*>([^<]*)</g)
		].map((m) => m[1]);

	it.each([
		'účet {$service}, token {$service}',
		'v službe {$service} b) {$service} meno',
		'from ${start} to ${end}',
		'$HOME/bin and $PATH',
		'{{$json.name}} and {{$json.id}}',
		'&lt;$a> and &lt;$b>',
		'"$a","$b"',
		'set $A=1; $B=2',
		'@{$user} says $total.',
		'{$n$} and 2$x$ and a$x$',
		'the $n$th item',
		'$a} b{$ and $$a} b{$$ and $a_{1$',
		'5 *$n$ 6 and [$n$](u)'
	])('leave placeholders and prices as text, dollars kept: %s', (md) => {
		expect(formulas(md)).toEqual([]);
		const dollars = (s: string) => s.split('$').length;
		expect(dollars(markdownHtml(md))).toBe(dollars(md));
	});

	it.each([
		['$x^2$ and $\\frac{a}{b}$', ['x^2', '\\frac{a}{b}']],
		['($n$), $k$-means, $x$/$y$', ['n', 'k', 'x']],
		['**$a$** and ~~$b$~~ and <b>$c$</b>', ['a', 'b', 'c']],
		['`a`$b$ and **a**$c$ and [a](u)$d$', ['b', 'c', 'd']],
		['costs $5, or $x$', ['x']],
		['$\\{a\\}$ and $f(x) = \\{ x$', ['\\{a\\}', 'f(x) = \\{ x']],
		['a$`x^2`$b', ['x^2']],
		['$a +\nb +\nc$ over lines', ['a +\nb +\nc']],
		['| a | b |\n|---|---|\n|$x$|$y$|', ['x', 'y']]
	])('read what GitHub draws: %s', (md, expected) => {
		expect(formulas(md)).toEqual(expected);
	});

	it('leave a heading its dollars where the headings are listed', () => {
		const text = 'účet {$service}, token {$service}';
		expect(markdownHeadings(parseMarkdown(`# ${text}\n`))[0].text).toBe(text);
	});

	it('leave a code span whole, whatever dollar opened before it', () => {
		expect(html('US$5 to US$10, `$x$`')).toBe(
			'<p>US$5 to US$10, <code>$x$</code></p>'
		);
		expect(html('$a `b$ c` d$ e')).toBe('<p>$a <code>b$ c</code> d$ e</p>');
		// Backticks that open no span are TeX's quotation marks.
		expect(formulas("$\\text{``a''}$")).toEqual(["\\text{``a''}"]);
	});

	it('close a $$ block left open as it is written, as a code fence is', () => {
		const put = (typed: string) =>
			insertProse('One.\n\nTwo.\n', { block: 0, part: 0 }, typed).text;
		const closed = 'One.\n\n$$\nx^2\n$$\n\nTwo.\n';
		expect(put('$$\nx^2')).toBe(closed);
		expect(put('$$\nx^2\n$$')).toBe(closed);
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
