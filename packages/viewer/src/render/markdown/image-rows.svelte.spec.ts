// Images that share a line with other images or with words flow in it, as on GitHub: a README's badges. One alone in
// its paragraph keeps a line of its own.
import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import Preview from '../Preview.svelte';
import { renderView } from '../table-testing';
import '../layout.css';

const badge = (width: number, height = 20) =>
	new Blob(
		[
			`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="teal"/></svg>`
		],
		{ type: 'image/svg+xml' }
	);
const FILES: Record<string, Blob> = {
	'a.svg': badge(90),
	'b.svg': badge(110),
	'c.svg': badge(70),
	'logo.svg': badge(300, 120)
};

const show = (text: string, more = {}) =>
	renderView(Preview, {
		value: parseMarkdown(text),
		localFile: (path: string) => Promise.resolve(FILES[path]),
		...more
	});
const img = (alt: string) =>
	document.querySelector<HTMLImageElement>(`.au-markdown img[alt="${alt}"]`);
/** Measures an image once it has loaded. */
async function box(alt: string) {
	await expect
		.poll(() => img(alt)?.complete && img(alt)!.naturalWidth)
		.toBeGreaterThan(0);
	return img(alt)!.getBoundingClientRect();
}
/** Tells whether `b` stands right of `a`, on one line with it. */
const beside = (a: DOMRect, b: DOMRect) =>
	b.left >= a.right
	&& b.left - a.right < 12
	&& a.top < b.bottom
	&& b.top < a.bottom;

describe('images that share a line', () => {
	it.each([
		['links on one line', '[![a](a.svg)](x) [![b](b.svg)](y) [![c](c.svg)](z)'],
		['on lines of their own', '![a](a.svg)\n![b](b.svg)\n![c](c.svg)'],
		[
			'centered HTML',
			'<p align="center">\n<a href="x"><img src="a.svg" alt="a"></a>\n<a href="y"><img src="b.svg" alt="b"></a>\n<img src="c.svg" alt="c">\n</p>'
		],
		['a heading', '# ![a](a.svg) ![b](b.svg) ![c](c.svg)'],
		['a table’s cell', '| x |\n| - |\n| ![a](a.svg) ![b](b.svg) ![c](c.svg) |']
	])('stand in a row: %s', async (_, text) => {
		await show(text);
		const [a, b, c] = [await box('a'), await box('b'), await box('c')];
		expect(beside(a, b)).toBe(true);
		expect(beside(b, c)).toBe(true);
	});

	it('are centered where the paragraph is', async () => {
		await show(
			'<p align="center"><img src="a.svg" alt="a"> <img src="b.svg" alt="b"></p>'
		);
		const [a, b] = [await box('a'), await box('b')];
		const p = img('a')!.closest('p')!.getBoundingClientRect();
		expect(a.left - p.left).toBeCloseTo(p.right - b.right, 0);
	});

	it('wrap on a phone, and take no more height as they arrive', async () => {
		await page.viewport(260, 700);
		onTestFinished(() => page.viewport(1400, 1000));
		let arrive = () => {};
		const waits = new Promise<void>((r) => (arrive = r));
		await show('![a](a.svg) ![b](b.svg) ![c](c.svg)\n\nAfter.', {
			localFile: async (path: string) => {
				await waits;
				return FILES[path];
			}
		});
		const p = () => img('a')!.closest('p')!;
		await expect.poll(() => img('a')).toBeTruthy();
		arrive();
		const [a, , c] = [await box('a'), await box('b'), await box('c')];
		expect(c.top).toBeGreaterThanOrEqual(a.bottom);
		// Each row is as high as a line of text.
		const line = parseFloat(getComputedStyle(p()).lineHeight);
		expect(p().getBoundingClientRect().height).toBeCloseTo(2 * line, 0);
	});

	it('stand beside those that wait for the reader, and those that aren’t there', async () => {
		await show(
			'![a](a.svg) ![gone](gone.svg) ![web](https://example.com/w.svg) ![b](b.svg)'
		);
		const [a, b] = [await box('a'), await box('b')];
		expect(
			Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2)
		).toBeLessThan(1);
		expect(document.querySelector('.au-image-missing')).toBeTruthy();
		expect(document.querySelector('.au-image-link')).toBeTruthy();
	});

	it('sit in a sentence', async () => {
		await show('See ![a](a.svg) here.');
		const a = await box('a');
		const p = img('a')!.closest('p')!.getBoundingClientRect();
		expect(a.left).toBeGreaterThan(p.left + 10);
		expect(p.height).toBeLessThan(2 * a.height);
	});
});

describe('an image alone in its paragraph', () => {
	it.each([
		['by itself', '![logo](logo.svg)'],
		['in a link', '[![logo](logo.svg)](x)'],
		['in a <picture>', '<picture><img src="logo.svg" alt="logo"></picture>']
	])('keeps a line of its own, with no room under it: %s', async (_, text) => {
		await show(`${text}\n\nAfter.`);
		const logo = await box('logo');
		const holder = img('logo')!
			.closest('p, .au-markdown')!
			.getBoundingClientRect();
		expect(getComputedStyle(img('logo')!).display).toBe('block');
		expect(logo.left).toBeCloseTo(holder.left, 0);
		expect(logo.height).toBe(120);
	});
});
