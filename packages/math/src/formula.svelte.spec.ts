import { afterAll, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { uninstall } from '@arbitrary-ui/core/plugins';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { install } from '@arbitrary-ui/viewer/plugins';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import './styles.css';
import { math } from './viewer';

install(math);
afterAll(() => uninstall('math'));

describe('formulas', () => {
	it('draw as MathML: in the line, displayed, and a math block', async () => {
		await render(Preview, {
			value: parseMarkdown(
				'Area $\\pi r^2$ and $$E = mc^2$$.\n\n```math\n\\frac{a}{b}\n```\n\n$$\nx_1\n$$\n'
			)
		});
		await expect
			.poll(() => document.querySelectorAll('.au-markdown math').length)
			.toBe(4);
		const [inline, shown, block, flow] =
			document.querySelectorAll('.au-markdown math');
		expect(inline.getAttribute('display')).not.toBe('block');
		for (const m of [shown, block, flow])
			expect(m.getAttribute('display')).toBe('block');
		expect(block.querySelector('mfrac')).not.toBeNull();
		// The TeX stays, read by screen readers and copied with the text.
		expect(inline.querySelector('annotation')?.textContent).toBe('\\pi r^2');
		expect(
			document
				.querySelector<HTMLElement>('.au-markdown code[data-drawn]')
				?.checkVisibility()
		).toBe(false);
	});

	it('show TeX it can’t read in its place, as written, saying so', async () => {
		await render(Preview, {
			value: parseMarkdown('Broken $\\frac{1}$ here.')
		});
		const tex = page.getByTitle(/Couldn't draw this formula/);
		await expect.element(tex).toHaveTextContent('\\frac{1}');
		expect(document.querySelector('.au-markdown math')).toBeNull();
	});
});
