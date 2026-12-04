import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { renderOnce, renderView } from '../render/table-testing';
import Preview from '../render/Preview.svelte';
import { builtInTheme, builtInThemes } from './index';
import { pageVariables } from './page-variables';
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
	delete document.documentElement.dataset.colorScheme;
});

describe('themes', () => {
	it('the built-in ones load, each named and with its CSS', () => {
		expect(builtInThemes.map((t) => t.name)).toEqual([
			'Color-blind safe',
			'Nord',
			'Paper',
			'Raw',
			'Slate',
			'Terminal'
		]);
		// Slate is the base styles every theme draws over, so it sets nothing itself.
		for (const t of builtInThemes)
			if (t.id !== 'builtin:slate') expect(t.css).toContain('{');
	});
	it('Raw frames a section in ink, square, and a section inside it with one rule', async () => {
		const raw = builtInTheme('raw')!;
		await render(Preview, {
			value: { info: { title: 'Pet shop', contact: { name: 'Ann' } } },
			theme: raw.css
		});
		await expect
			.poll(() => document.querySelectorAll('.au-section').length)
			.toBe(2);
		const [outer, inner] = [...document.querySelectorAll('.au-section')].map(
			(s) => getComputedStyle(s)
		);
		expect(outer.borderLeftWidth).toBe('2px');
		expect(outer.borderTopLeftRadius).toBe('0px');
		expect(outer.borderLeftColor).toBe(outer.color);
		expect(inner.borderLeftWidth).toBe('0px');
		expect(inner.borderTopWidth).toBe('2px');
	});
	describe('a theme on the preview', () => {
		renderOnce(() => renderView(Preview, { value: orders, theme: paper.css }));

		it('restyles it: its colors, font and background', async () => {
			await expect
				.poll(() => style().backgroundColor)
				.toBe('rgb(251, 248, 241)');
			expect(style().fontFamily).toContain('Charter');
			expect(style().getPropertyValue('--cat-1').trim()).toBe('#a54b22');
			// Text takes the theme's ink, not the page's: Paper's neutral-900.
			expect(style().color).toBe('rgb(36, 31, 25)');
		});

		it('its dark version follows the page', async () => {
			document.documentElement.dataset.colorScheme = 'dark';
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

	it('sets its colors on the page, light and dark, and the page’s roles follow them', () => {
		const el = apply(paper.css);
		try {
			expect(page().getPropertyValue('--color-canvas')).toBe('#fbf8f1');
			// A role mixed from the theme's colors, as in the preview.
			expect(page().getPropertyValue('--color-tint')).toContain('#241f19');
			const light = page().getPropertyValue('--color-surface');
			document.documentElement.dataset.colorScheme = 'dark';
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
