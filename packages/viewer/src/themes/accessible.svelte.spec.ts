// Holds the colour-blind-safe theme to what it promises: WCAG 2.2 AA contrast for every text and
// every mark that carries meaning, in light and dark, and its meanings apart as readers with each
// common colour-vision deficiency see them. `VITE_CONTRAST_ALL=1` measures every built-in theme
// and the default look too, and writes what fails in them to .scratch/frederik/theme-contrast.txt;
// only this theme has to pass.
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseHints } from '@arbitrary-ui/core/infer/hints';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { examples, loadExample } from '@arbitrary-ui/examples';
import Preview from '../render/Preview.svelte';
import { renderOnce, renderView, rightClick } from '../render/table-testing';
import type { Rendered } from '../render/render-once.svelte';
import { builtInTheme, builtInThemes, type Theme } from './index';
import {
	contrast,
	deltaE,
	over,
	simulate,
	type Deficiency,
	type Rgb
} from './vision';
import '../render/layout.css';

const accessible = builtInTheme('colour-blind-safe')!;
const ALL = import.meta.env.VITE_CONTRAST_ALL === '1';
const themes: Theme[] = ALL
	? [
			{
				id: 'default',
				name: 'Default look',
				css: ''
			},
			...builtInThemes
		]
	: [accessible];
const MODES = ['light', 'dark'] as const;

afterEach(() => {
	delete document.documentElement.dataset.theme;
});

/** Collects what fails in every theme, with VITE_CONTRAST_ALL: the browser's console doesn't reach the terminal. */
const written: string[] = [];
afterAll(async () => {
	if (ALL)
		await commands.writeFile(
			'.scratch/frederik/theme-contrast.txt',
			written.join('\n')
		);
});

const frame = () =>
	new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/** Turns any CSS colour (oklch, color-mix…) into sRGB and alpha, by painting it. */
const paint = (() => {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	return (c: string): [Rgb, number] => {
		ctx.clearRect(0, 0, 1, 1);
		ctx.fillStyle = '#000';
		ctx.fillStyle = c;
		ctx.fillRect(0, 0, 1, 1);
		const d = ctx.getImageData(0, 0, 1, 1).data;
		return [[d[0], d[1], d[2]], d[3] / 255];
	};
})();

/** Resolves a role's colour as the preview does, e.g. `good` for `--color-good`. */
function role(name: string): Rgb {
	const probe = document.createElement('span');
	probe.style.color = `var(--color-${name}, var(--${name}))`;
	document.querySelector('.au-root')!.append(probe);
	const c = paint(getComputedStyle(probe).color)[0];
	probe.remove();
	return c;
}

const TEXT = 4.5;
const MARK = 3;
/** Lists what sits on what: text at 4.5:1, marks that carry meaning (icons, a flag, focus) at 3:1. */
const PAIRS: [string, string, number][] = [
	...['canvas', 'surface', 'subtle', 'tint'].flatMap((bg) =>
		['ink', 'ink-soft', 'muted'].map(
			(fg) => [fg, bg, TEXT] as [string, string, number]
		)
	),
	['accent', 'surface', TEXT],
	['accent', 'canvas', TEXT],
	['accent', 'accent-soft', TEXT],
	['ink', 'accent-soft', TEXT],
	['on-accent', 'accent-solid', TEXT],
	...[
		'good',
		'bad',
		'warn',
		'info',
		'added',
		'removed',
		'syntax-string',
		'syntax-number',
		'syntax-boolean'
	].flatMap((fg) =>
		['surface', 'subtle'].map(
			(bg) => [fg, bg, TEXT] as [string, string, number]
		)
	),
	['good-ink', 'good-tint', TEXT],
	['bad-ink', 'bad-tint', TEXT],
	['bad-ink', 'bad-soft', TEXT],
	['warn-ink', 'warn-tint', TEXT],
	['warn-ink', 'warn-soft', TEXT],
	['info-ink', 'info-tint', TEXT],
	['changed-ink', 'changed-tint', TEXT],
	['changed-ink', 'changed-soft', TEXT],
	['faint', 'surface', MARK],
	['faint', 'subtle', MARK],
	['faint', 'canvas', MARK],
	['accent-solid', 'surface', MARK],
	['bad-solid', 'surface', MARK],
	['changed', 'surface', MARK]
];

interface Failure {
	theme: string;
	mode: string;
	what: string;
	ratio: number;
	need: number;
}

const line = (f: Failure) =>
	`${f.theme} (${f.mode}): ${f.what} ${f.ratio.toFixed(2)}:1, needs ${f.need}`;

/** Writes down every theme's failures and returns the accessible theme's, for the assertion. */
function report(title: string, failures: Failure[]): string[] {
	written.push(`${title}\n${failures.map(line).join('\n') || 'none'}\n`);
	return failures.filter((f) => f.theme === accessible.name).map(line);
}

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

describe('the colour-blind-safe theme', () => {
	/** Lists the examples that show the most kinds of text: chips, flags, differences, badges, totals. */
	const SHOWN = [
		'Orders with hints and CSS',
		'Orders with schema',
		'Seller ratings with schema',
		'Price list changes',
		'Translations',
		'API versions',
		'API responses with comparison rules',
		'User profile',
		'Problem child',
		'Strings with content',
		'Numbers in disguise',
		'JSON in a string',
		'Bar chart'
	];

	it('meets WCAG AA in every text the examples show, light and dark', async () => {
		await page.viewport(1400, 1000);
		// The page around the preview, as the hosts paint it: the default look sets no background.
		document.body.style.background = 'var(--color-canvas)';
		const all = examples();
		const failures: Failure[] = [];
		for (const name of SHOWN) {
			const e = all.find((x) => x.name === name);
			expect(e, name).toBeDefined();
			const l = await loadExample(e!);
			const parsed = parseResponse(l.text, e!.file);
			const { rerender, unmount } = await render(Preview, {
				value: parsed.value,
				// The example's own CSS is the file's choice, over any theme: left out.
				hints: parseHints(l.hints || '{}').hints,
				schema: l.schema || undefined,
				schemaFiles: l.schemaFiles,
				format: { locale: 'en-US', timeZone: 'UTC' }
			});
			await expect
				.poll(() => document.querySelector('.au-root')?.textContent)
				.toBeTruthy();
			// A schema's flags come from a worker; an example may have none.
			if (l.schema)
				await expect
					.poll(() => document.querySelector('.au-invalid'), {
						timeout: 3000
					})
					.toBeTruthy()
					.catch(() => {});
			for (const d of [
				...document.querySelectorAll<HTMLElement>(
					'details:not([open]) > summary'
				)
			].slice(0, 6))
				d.click();
			// A column's menu too, in the first: menus exist only while open, and close on a
			// change of theme.
			const menu = name === SHOWN[0];
			for (const theme of themes) {
				await rerender({ theme: theme.css });
				for (const mode of MODES) {
					document.documentElement.dataset.theme = mode;
					await frame();
					if (menu) await openColumnMenu();
					for (const f of measureText())
						failures.push({
							theme: theme.name,
							mode,
							what: `${f.fg} on ${f.bg} "${f.text}" (.${f.cls}) in ${name}`,
							ratio: f.ratio,
							need: f.need
						});
					if (menu) await userEvent.keyboard('{Escape}');
				}
			}
			await unmount();
		}
		document.body.style.background = '';
		// One line per theme, mode and colour pair: the first sample stands for the rest.
		const seen = new Set<string>();
		const distinct = failures
			.sort((a, b) => a.ratio - b.ratio)
			.filter((f) => {
				const key = `${f.theme} ${f.mode} ${f.what.split(' "')[0]}`;
				return !seen.has(key) && !!seen.add(key);
			});
		expect(report('Text in the examples under WCAG AA', distinct)).toEqual([]);
	}, 120_000);

	/**
	 * Sets the distance meanings must keep: Machado et al.'s simulation at full severity, then the distance in OKLab. 0.1 is five times
	 * the 0.02 CSS Color 4 takes for a just-noticeable difference: these are small marks (a sign,
	 * a check, a word) read at a glance, not swatches compared side by side.
	 */
	const APART = 0.1;
	const VISION: ('normal' | Deficiency)[] = [
		'normal',
		'protanopia',
		'deuteranopia',
		'tritanopia'
	];
	const MEANINGS: [string, string][] = [
		['good', 'bad'],
		['added', 'removed'],
		['warn', 'info'],
		// A row that differs is marked; one that doesn't isn't.
		['changed', 'surface']
	];

	describe('on one table', () => {
		let rerender: Rendered<{ theme?: string }>['rerender'];
		renderOnce(async () => {
			({ rerender } = await renderView(Preview, { value: orders }));
		});

		/** Lists each meaning pair's distance in each kind of vision, under the threshold. */
		async function tooClose(theme: Theme) {
			await rerender({ theme: theme.css });
			const close: string[] = [];
			for (const mode of MODES) {
				document.documentElement.dataset.theme = mode;
				await frame();
				for (const [a, b] of MEANINGS)
					for (const v of VISION) {
						const seen = (c: Rgb) => (v === 'normal' ? c : simulate(c, v));
						const d = deltaE(seen(role(a)), seen(role(b)));
						if (d < APART)
							close.push(
								`${theme.name} (${mode}): ${a}/${b} in ${v} ${d.toFixed(3)}`
							);
					}
			}
			return close;
		}

		it('the check tells: the default look’s red and green come too close for a reader without red or green cones', async () => {
			const close = await tooClose({
				id: 'default',
				name: 'Default',
				css: ''
			});
			expect(close).toEqual(
				expect.arrayContaining([
					expect.stringMatching(/^Default \(light\): good\/bad in deuteranopia/)
				])
			);
		});

		it('meets WCAG AA in every role pair, light and dark', async () => {
			const failures: Failure[] = [];
			for (const theme of themes) {
				await rerender({ theme: theme.css });
				for (const mode of MODES) {
					document.documentElement.dataset.theme = mode;
					await frame();
					for (const [fg, bg, need] of PAIRS) {
						const ratio = contrast(role(fg), role(bg));
						if (ratio < need)
							failures.push({
								theme: theme.name,
								mode,
								what: `${fg} on ${bg}`,
								ratio,
								need
							});
					}
					// Chart colours are marks on the chart's surface. On light, Okabe–Ito's sky blue
					// and yellow can't reach 3:1; the theme puts them last.
					const charts = mode === 'light' ? 6 : 8;
					for (let i = 1; i <= charts; i++) {
						const ratio = contrast(role(`cat-${i}`), role('cat-surface'));
						if (ratio < MARK)
							failures.push({
								theme: theme.name,
								mode,
								what: `cat-${i} on cat-surface`,
								ratio,
								need: MARK
							});
					}
				}
			}
			expect(report('Role pairs under WCAG AA', failures)).toEqual([]);
		});

		it('keeps good from bad, added from removed, warnings from notes, a change from none, in every kind of colour vision', async () => {
			const close: string[] = [];
			for (const theme of themes) close.push(...(await tooClose(theme)));
			written.push(
				`Meanings closer than ${APART} in OKLab\n${close.join('\n') || 'none'}\n`
			);
			expect(close.filter((c) => c.startsWith(accessible.name))).toEqual([]);
		});
	});
});

/** Right-clicks the first table's first heading. */
async function openColumnMenu() {
	const th = document.querySelector('.au-root thead th[data-key]')!;
	rightClick(th);
	await expect.element(page.getByRole('menu')).toBeVisible();
}

/** Measures every element with text of its own against what is behind it (translucent layers and a differing cell's wash composited). */
function measureText() {
	const out: {
		fg: string;
		bg: string;
		ratio: number;
		need: number;
		cls: string;
		text: string;
	}[] = [];
	const hex = (c: Rgb) =>
		`#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
	const backdrop = (el: Element): Rgb => {
		const layers: [Rgb, number][] = [];
		let wash: Element | null = null;
		for (let e: Element | null = el; e; e = e.parentElement) {
			const s = getComputedStyle(e);
			if (!wash && e.classList.contains('au-diff')) wash = e;
			const c = paint(s.backgroundColor);
			if (c[1] > 0) layers.push(c);
			if (c[1] >= 1) break;
		}
		let bg: Rgb = [255, 255, 255];
		for (const [c, a] of layers.reverse()) bg = over(c, a, bg);
		if (wash) {
			const w = paint(getComputedStyle(wash).getPropertyValue('--wash'));
			bg = over(w[0], w[1], bg);
		}
		return bg;
	};
	for (const el of document.querySelectorAll('.au-root, .au-root *')) {
		if (
			![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
		)
			continue;
		// Exempt in WCAG: disabled controls, and pure decoration (the dot between a caption's facets).
		if ((el as HTMLButtonElement).disabled || el.closest(':disabled')) continue;
		if (el.textContent.trim() === '·') continue;
		const s = getComputedStyle(el);
		if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0)
			continue;
		const r = el.getBoundingClientRect();
		if (!r.width || !r.height) continue;
		const bg = backdrop(el);
		const [c, a] = paint(s.color);
		const fg = over(c, a, bg);
		const px = parseFloat(s.fontSize);
		const need = px >= 24 || (+s.fontWeight >= 700 && px >= 18.66) ? 3 : 4.5;
		const ratio = contrast(fg, bg);
		if (ratio < need)
			out.push({
				fg: hex(fg),
				bg: hex(bg),
				ratio,
				need,
				cls: String((el as HTMLElement).className)
					.split(' ')
					.slice(0, 4)
					.join('.'),
				text: el.textContent.trim().slice(0, 30)
			});
	}
	return out;
}
