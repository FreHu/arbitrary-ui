import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
	box,
	matchAt,
	status
} from '@arbitrary-ui/viewer/render/find/find-testing';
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
			'Area $\\pi r^2$ and $$E = mc^2$$.\n\n```math\n\\frac{a}{b}\n```\n\n$$\nx_1\n$$\n\nBroken $\\frac{1}$ here, $`\\frac{2}`$ and $$\\frac{3}$$.\n\n$$\n\\frac{4}\n$$\n'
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

	it('take the whole of what \\pdv differentiates (ronkok/Temml#157, in 0.14.1)', async () => {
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

	it('show TeX it can’t read in its place, as written with its dollars, saying so', async () => {
		const tex = page.getByTitle(/Couldn't draw this formula/);
		await expect.poll(() => tex.elements().length).toBe(4);
		expect(tex.elements().map((e) => e.textContent)).toEqual([
			'$\\frac{1}$',
			'$`\\frac{2}`$',
			'$$\\frac{3}$$',
			'$$\n\\frac{4}\n$$'
		]);
		expect(tex.elements()[0].closest('p')?.querySelector('math')).toBeNull();
	});
});

describe('placeholders with a dollar', () => {
	const text = 'účet {$service}, token {$service}';
	renderOnce(() =>
		showMarkdown(
			`# One ${text}\n\nTwo ${text}.\n\n| a | b |\n|---|---|\n| ${text} | 1 |\n| x | 2 |\n`
		)
	);

	it('show, are found and copied with it', async () => {
		await expect.poll(() => document.querySelector('.au-td')).toBeTruthy();
		for (const [at, shown] of [
			['h1', `One ${text}`],
			['.au-markdown p', `Two ${text}.`],
			['tbody .au-td[data-key="a"]', text]
		])
			expect(document.querySelector(at)?.textContent?.trim()).toBe(shown);

		getSelection()!.selectAllChildren(
			document.querySelector('.au-markdown p')!
		);
		// What the browser copies.
		expect(getSelection()!.toString().trim()).toBe(`Two ${text}.`);
		getSelection()!.removeAllRanges();

		await userEvent.keyboard('{Control>}f{/Control}');
		await expect.poll(() => document.activeElement === box()).toBe(true);
		await userEvent.fill(box()!, '{$service}');
		await expect.poll(status).toBe(matchAt('1', '6'));
	});
});
