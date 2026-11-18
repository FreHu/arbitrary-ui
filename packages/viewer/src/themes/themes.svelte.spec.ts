import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { renderOnce, renderView } from '../render/table-testing';
import Preview from '../render/Preview.svelte';
import { builtInTheme, builtInThemes } from './index';
import { pageVariables } from './page';
import '../render/layout.css';

const orders = [
	{
		id: 1,
		customer: 'Ann',
		amount: 12.5
	},
	{
		id: 2,
		customer: 'Bob',
		amount: 99
	}
];
const paper = builtInTheme('paper')!;
const style = () => getComputedStyle(document.querySelector('.au-root')!);

afterEach(() => {
	delete document.documentElement.dataset.theme;
});

describe('themes', () => {
	it('the built-in ones load, each named and with its CSS', () => {
		expect(builtInThemes.map((t) => t.name)).toEqual([
			'Colour-blind safe',
			'Nord',
			'Outline',
			'Paper',
			'Terminal'
		]);
		for (const t of builtInThemes) expect(t.css).toContain('{');
	});
	it('Outline drops sections’ frames and hangs their content off a guide line', async () => {
		const outline = builtInTheme('outline')!;
		await render(Preview, {
			value: { info: { title: 'Pet shop', version: '1.0.0' } },
			theme: outline.css
		});
		await expect
			.poll(() => document.querySelector('.au-section-body'))
			.toBeTruthy();
		const section = getComputedStyle(document.querySelector('.au-section')!);
		const body = getComputedStyle(document.querySelector('.au-section-body')!);
		expect(section.borderTopWidth).toBe('0px');
		expect(body.borderLeftWidth).toBe('1px');
	});
	describe('a theme on the preview', () => {
		renderOnce(() => renderView(Preview, { value: orders, theme: paper.css }));

		it('restyles it: its colours, font and background', async () => {
			await expect
				.poll(() => style().backgroundColor)
				.toBe('rgb(251, 248, 241)');
			expect(style().fontFamily).toContain('Charter');
			expect(style().getPropertyValue('--cat-1').trim()).toBe('#a54b22');
			// Text takes the theme's ink, not the page's: Paper's neutral-900.
			expect(style().color).toBe('rgb(36, 31, 25)');
		});

		it('its dark version follows the page', async () => {
			document.documentElement.dataset.theme = 'dark';
			await expect.poll(() => style().backgroundColor).toBe('rgb(22, 18, 14)');
		});
	});

	it('a file’s own CSS goes on top of the theme', async () => {
		await render(Preview, {
			value: orders,
			theme: paper.css,
			css: '& { background: rgb(1, 2, 3); }'
		});
		await expect.poll(() => style().backgroundColor).toBe('rgb(1, 2, 3)');
		expect(style().fontFamily).toContain('Charter');
	});
});

describe('a theme on the page around the preview', () => {
	const page = () => getComputedStyle(document.documentElement);
	function apply(css: string) {
		const el = document.createElement('style');
		el.textContent = pageVariables(css);
		document.head.append(el);
		return el;
	}

	it('sets its colours on the page, light and dark, and the page’s roles follow them', () => {
		const el = apply(paper.css);
		try {
			expect(page().getPropertyValue('--color-neutral-50')).toBe('#fbf8f1');
			// A role picks its step of the theme's scale, as in the preview.
			expect(page().getPropertyValue('--color-canvas').trim()).toBe(
				page().getPropertyValue('--color-neutral-50')
			);
			const light = page().getPropertyValue('--color-surface');
			document.documentElement.dataset.theme = 'dark';
			expect(page().getPropertyValue('--color-surface')).not.toBe(light);
		} finally {
			el.remove();
		}
	});

	it('takes only variables, and only from the preview’s root', () => {
		const css = pageVariables(
			'& { --a: 1; font-family: serif; } .au-th { --b: 2; } :root:has(&) body { --c: 3; } @media (min-width: 1px) { & { --d: 4; } }'
		);
		expect(css).toContain('--a: 1');
		expect(css).toContain('--d: 4');
		expect(css).not.toMatch(/font-family|--b|--c/);
	});
});
