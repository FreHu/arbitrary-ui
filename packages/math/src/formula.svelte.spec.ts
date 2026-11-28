import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import {
	renderOnce,
	showMarkdown,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import './styles.css';
import { math } from './viewer';

withPlugin(math);

describe('formulas', () => {
	renderOnce(() =>
		showMarkdown(
			'Area $\\pi r^2$ and $$E = mc^2$$.\n\n```math\n\\frac{a}{b}\n```\n\n$$\nx_1\n$$\n\nBroken $\\frac{1}$ here.\n'
		)
	);

	it('draw as MathML: in the line, displayed, and a math block', async () => {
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

	it('take the whole of what \\pdv differentiates (Temml patched, ronkok/Temml#157)', async () => {
		const tex = String.raw`\pdv{xy}{t} + \pdv{\mathbf{B}}{t}`;
		const host = document.body.appendChild(document.createElement('div'));
		const { default: temml } = await import('temml');
		host.innerHTML = temml.renderToString(tex, { throwOnError: true });
		const numerators = [...host.querySelectorAll('mfrac')].map(
			(f) => f.firstElementChild?.textContent
		);
		host.remove();
		expect(numerators).toEqual(['∂xy', '∂𝐁']);
	});

	it('show TeX it can’t read in its place, as written, saying so', async () => {
		const tex = page.getByTitle(/Couldn't draw this formula/);
		await expect.element(tex).toHaveTextContent('\\frac{1}');
		expect(tex.element().closest('p')?.querySelector('math')).toBeNull();
	});
});
